import { readFile, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { loadReport } from "./report-store.mjs";
import { initEnv } from "./env-utils.mjs";

const DEFAULT_NOTION_DATABASE_ID = "3647db4dc72f80d4a4f7fcd09f52853d";

function text(content, href) {
  return {
    type: "text",
    text: {
      content,
      ...(href ? { link: { url: href } } : {})
    }
  };
}

function paragraph(content) {
  return {
    object: "block",
    type: "paragraph",
    paragraph: {
      rich_text: Array.isArray(content) ? content : [text(content)]
    }
  };
}

function heading2(content) {
  return {
    object: "block",
    type: "heading_2",
    heading_2: {
      rich_text: [text(content)]
    }
  };
}

function image(url, caption) {
  return {
    object: "block",
    type: "image",
    image: {
      type: "external",
      external: { url },
      caption: caption ? [text(caption)] : []
    }
  };
}

function uploadedImage(fileUploadId, caption) {
  return {
    object: "block",
    type: "image",
    image: {
      type: "file_upload",
      file_upload: { id: fileUploadId },
      caption: caption ? [text(caption)] : []
    }
  };
}

function bulleted(content) {
  return {
    object: "block",
    type: "bulleted_list_item",
    bulleted_list_item: {
      rich_text: Array.isArray(content) ? content : [text(content)]
    }
  };
}

function code(content) {
  return {
    object: "block",
    type: "code",
    code: {
      language: "plain text",
      rich_text: [text(content)]
    }
  };
}

function mimeTypeFor(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const types = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif"
  };

  return types[ext] || "application/octet-stream";
}

async function uploadFileToNotion({ token, notionVersion, filePath }) {
  const body = await readFile(filePath);
  const fileStat = await stat(filePath);
  const filename = path.basename(filePath);
  const contentType = mimeTypeFor(filePath);

  if (fileStat.size > 20 * 1024 * 1024) {
    throw new Error(`File is larger than 20 MB: ${filePath}`);
  }

  const createResponse = await fetch("https://api.notion.com/v1/file_uploads", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Notion-Version": notionVersion,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      mode: "single_part",
      filename,
      content_type: contentType
    })
  });

  const createData = await createResponse.json();

  if (!createResponse.ok) {
    throw new Error(
      `Create file upload failed for ${filePath}: ${JSON.stringify(createData)}`
    );
  }

  const form = new FormData();
  form.append("file", new Blob([body], { type: contentType }), filename);

  const sendResponse = await fetch(createData.upload_url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Notion-Version": notionVersion
    },
    body: form
  });

  const sendData = await sendResponse.json();

  if (!sendResponse.ok) {
    throw new Error(
      `Send file upload failed for ${filePath}: ${JSON.stringify(sendData)}`
    );
  }

  return createData.id;
}

async function buildImageUploads({ token, notionVersion, imageMode, report }) {
  if (imageMode !== "upload") {
    return { cover: null, projects: new Map() };
  }

  const uploads = {
    cover: null,
    projects: new Map()
  };

  if (report.coverImagePath && existsSync(report.coverImagePath)) {
    uploads.cover = await uploadFileToNotion({
      token,
      notionVersion,
      filePath: report.coverImagePath
    });
  }

  for (const project of report.projects) {
    if (!project.imagePath || !existsSync(project.imagePath)) continue;

    const fileUploadId = await uploadFileToNotion({
      token,
      notionVersion,
      filePath: project.imagePath
    });
    uploads.projects.set(project.name, fileUploadId);
  }

  return uploads;
}

function projectBlocks(project, index, { imageMode, imageUploads }) {
  const blocks = [
    heading2(`${index}. ${project.name}`),
    paragraph(`项目类型：${project.projectType || "开源项目"}`),
    paragraph(project.does),
    ...(project.businessValue ? [paragraph(project.businessValue)] : []),
    ...(project.detail ? [paragraph(project.detail)] : []),
    paragraph(project.strong),
    bulleted(`适合拿来做什么：${(project.useCases || []).join("；") || "先收藏观察，再看是否能解决当前问题。"}`),
    bulleted(`适合谁、什么时候用：${project.fit}`),
    bulleted([text("地址："), text(project.url, project.url)]),
    bulleted(`难度：${project.difficulty}。${project.judgment}`),
    bulleted(`落地前注意：${project.risk || "先看 README、license、最近提交和 issue，不要只看 Star。"}`)
  ];

  if (imageMode === "external") {
    return [blocks[0], image(project.image, project.name), ...blocks.slice(1)];
  }

  if (imageMode === "upload") {
    const fileUploadId = imageUploads.projects.get(project.name);
    if (fileUploadId) {
      return [blocks[0], uploadedImage(fileUploadId, project.name), ...blocks.slice(1)];
    }
  }

  return blocks;
}

function buildChildren({ imageMode, imageUploads, report }) {
  const children = [
    paragraph(report.intro),
    heading2("本期项目"),
    ...report.projects.map((project) =>
      bulleted(`${project.name}｜${project.projectType || "开源项目"}｜${project.stars}｜难度：${project.difficulty}`)
    ),
    ...report.projects.flatMap((project, index) =>
      projectBlocks(project, index + 1, { imageMode, imageUploads })
    ),
    heading2("最后怎么选"),
    paragraph(report.closing),
    heading2("来源"),
    bulleted([text("GitHub Trending: "), text(report.source, report.source)]),
    ...report.projects.map((project) =>
      bulleted([text(`${project.name}: `), text(project.url, project.url)])
    )
  ];

  if (imageMode === "external") {
    return [image(report.coverImage, "封面图"), ...children];
  }

  if (imageMode === "upload" && imageUploads.cover) {
    return [uploadedImage(imageUploads.cover, "封面图"), ...children];
  }

  return children;
}

function buildProperties(env, report) {
  const titleProperty = env.NOTION_TITLE_PROPERTY || "标题";
  const statusProperty = env.NOTION_STATUS_PROPERTY || "状态";
  const statusValue = env.NOTION_STATUS_VALUE || "草稿";
  const weekProperty = env.NOTION_WEEK_PROPERTY || "发布周";
  const topicsProperty = env.NOTION_TOPICS_PROPERTY || "主题";
  const projectCountProperty = env.NOTION_PROJECT_COUNT_PROPERTY || "项目数";
  const sourceProperty = env.NOTION_SOURCE_PROPERTY || "来源";
  const audienceProperty = env.NOTION_AUDIENCE_PROPERTY || "适合人群";
  const channelProperty = env.NOTION_CHANNEL_PROPERTY || "发布渠道";
  const imageMode = env.NOTION_IMAGE_MODE || "none";
  const coverProperty = imageMode !== "none" ? env.NOTION_COVER_PROPERTY || "封面图" : "";
  const imageUploads = env.__IMAGE_UPLOADS;

  const properties = {
    [titleProperty]: {
      title: [{ text: { content: report.title } }]
    },
  };

  if (statusProperty) {
    properties[statusProperty] = {
      select: { name: statusValue }
    };
  }

  if (weekProperty) {
    properties[weekProperty] = {
      date: { start: report.date }
    };
  }

  if (topicsProperty) {
    properties[topicsProperty] = {
      multi_select: report.topics.map((name) => ({ name }))
    };
  }

  if (projectCountProperty) {
    properties[projectCountProperty] = {
      number: report.projectCount
    };
  }

  if (sourceProperty) {
    properties[sourceProperty] = {
      url: report.source
    };
  }

  if (audienceProperty) {
    properties[audienceProperty] = {
      multi_select: report.audience.map((name) => ({ name }))
    };
  }

  if (channelProperty) {
    properties[channelProperty] = {
      multi_select: report.channels.map((name) => ({ name }))
    };
  }

  if (coverProperty) {
    if (imageMode === "upload" && imageUploads?.cover) {
      properties[coverProperty] = {
        files: [
          {
            name: path.basename(report.coverImagePath || "cover.png"),
            type: "file_upload",
            file_upload: { id: imageUploads.cover }
          }
        ]
      };
    } else if (imageMode === "external") {
      properties[coverProperty] = {
        files: [
          {
            name: "cover",
            type: "external",
            external: { url: report.coverImage }
          }
        ]
      };
    }
  }

  return properties;
}

async function createPage() {
  const report = await loadReport();
  const env = await initEnv();
  const token = env.NOTION_TOKEN;
  const databaseId = env.NOTION_DATABASE_ID || DEFAULT_NOTION_DATABASE_ID;
  const notionVersion = env.NOTION_VERSION || "2026-03-11";
  const imageMode = env.NOTION_IMAGE_MODE || "none";

  if (!token || token === "ntn_xxx") {
    console.error(
      [
        "Missing Notion config.",
        "1. Copy .env.example to .env",
        "2. Fill NOTION_TOKEN",
        `3. This script will write to database: ${databaseId}`,
        "4. Share the Notion database with your integration",
        "5. Run: npm run upload:notion"
      ].join("\n")
    );
    process.exit(1);
  }

  if (!databaseId) {
    console.error(
      [
        "Missing NOTION_DATABASE_ID.",
        "Use the target database id:",
        DEFAULT_NOTION_DATABASE_ID,
        "3. Share the Notion database with your integration",
        "4. Run: npm run upload:notion"
      ].join("\n")
    );
    process.exit(1);
  }

  const imageUploads = await buildImageUploads({ token, notionVersion, imageMode, report });
  const effectiveEnv = { ...env, __IMAGE_UPLOADS: imageUploads };

  const response = await fetch("https://api.notion.com/v1/pages", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Notion-Version": notionVersion,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      parent: { database_id: databaseId },
      ...(imageMode === "upload" && imageUploads.cover
        ? {
            cover: {
              type: "file_upload",
              file_upload: { id: imageUploads.cover }
            }
          }
        : {}),
      ...(imageMode === "external"
        ? {
            cover: {
              type: "external",
              external: { url: report.coverImage }
            }
          }
        : {}),
      properties: buildProperties(effectiveEnv, report),
      children: buildChildren({ imageMode, imageUploads, report })
    })
  });

  const data = await response.json();

  if (!response.ok) {
    console.error("Notion upload failed:");
    console.error(JSON.stringify(data, null, 2));
    process.exit(1);
  }

  console.log(`Created Notion draft: ${data.url}`);
}

createPage();
