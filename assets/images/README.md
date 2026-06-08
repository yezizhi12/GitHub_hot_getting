# Image assets

Put image2-generated images here before uploading to Notion.

Expected paths:

```text
assets/images/2026-W21-cover.png
assets/images/2026-W21-autogpt.png
assets/images/2026-W21-ollama.png
assets/images/2026-W21-dify.png
assets/images/2026-W21-open-webui.png
assets/images/2026-W21-langchain.png
```

When `NOTION_IMAGE_MODE=upload`, `scripts/upload-to-notion.mjs` uploads these local files to Notion file storage and inserts them into the page.
