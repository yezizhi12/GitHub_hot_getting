export const report = {
  title: "第21周GitHub热门项目推荐：5 个值得收藏的 AI 开源项目",
  issue: "2026-W21",
  date: "2026-05-19",
  projectCount: 5,
  source: "https://github.com/trending?since=weekly",
  topics: ["AI 开发", "Agent", "开源项目"],
  audience: ["开发者", "技术负责人", "独立开发者"],
  channels: ["Notion"],
  coverImage:
    "https://opengraph.githubassets.com/github-hot-projects-weekly/Significant-Gravitas/AutoGPT",
  coverImagePath: "assets/images/2026-W21-cover.png",
  intro:
    "本期选 5 个 Star 很高、讨论度也高的 AI 项目。重点看它们能干什么、谁适合用、上手难不难。",
  projects: [
    {
      name: "AutoGPT",
      repo: "Significant-Gravitas/AutoGPT",
      url: "https://github.com/Significant-Gravitas/AutoGPT",
      stars: "184k+",
      difficulty: "中高",
      image:
        "https://opengraph.githubassets.com/github-hot-projects-weekly/Significant-Gravitas/AutoGPT",
      imagePath: "assets/images/2026-W21-autogpt.png",
      imagePrompt:
        "An AI agent control room, multiple task cards connected by workflow lines, a central autonomous assistant planning and executing tasks, clean product illustration, GitHub open source style, 16:9, no text",
      does:
        "AutoGPT 是做 AI Agent 的。你给它一个目标，它会尝试拆任务、调工具、跑流程。",
      strong:
        "它比较适合研究 Agent 平台形态，任务规划、工作流、部署、监控这些模块都有涉及。",
      fit:
        "适合 AI 产品经理、Agent 开发者、自动化团队。适合做调研、原型、内部自动化 Demo。不要一上来就接核心业务系统。",
      judgment:
        "概念多，部署和调试都有门槛。生产使用前要先处理权限、审计和失败兜底。"
    },
    {
      name: "Ollama",
      repo: "ollama/ollama",
      url: "https://github.com/ollama/ollama",
      stars: "172k+",
      difficulty: "低到中",
      image:
        "https://opengraph.githubassets.com/github-hot-projects-weekly/ollama/ollama",
      imagePath: "assets/images/2026-W21-ollama.png",
      imagePrompt:
        "A developer running large language models locally on a laptop and small server, model blocks downloaded into a local machine, simple technical illustration, warm desk lighting, 16:9, no text",
      does:
        "Ollama 是本地跑大模型的工具。你可以在电脑或服务器上拉模型、运行模型。",
      strong:
        "它把本地跑模型这件事简化了很多，开发者不用先折腾一堆环境。",
      fit:
        "适合开发者、AI 应用团队、想做私有化部署的企业。适合测试本地模型、做内网 AI 工具、减少对外部 API 的依赖。",
      judgment:
        "跑起来不难，但模型效果、显存、速度和机器成本要自己测。"
    },
    {
      name: "Dify",
      repo: "langgenius/dify",
      url: "https://github.com/langgenius/dify",
      stars: "142k+",
      difficulty: "中",
      image:
        "https://opengraph.githubassets.com/github-hot-projects-weekly/langgenius/dify",
      imagePath: "assets/images/2026-W21-dify.png",
      imagePrompt:
        "A visual AI app builder interface with workflow blocks, chatbot panel, knowledge base cards, and model settings, clean SaaS product style, 16:9, no text",
      does:
        "Dify 是一个 LLM 应用开发平台。可以做聊天机器人、知识库问答、Agent 工作流，也能接不同模型。",
      strong:
        "它对业务团队比较友好，有可视化界面，做 Demo 快，研发也能继续往深处改。",
      fit:
        "适合企业 AI 应用团队、产品经理、低代码团队。适合快速搭客服机器人、内部知识库、AI 工作流。",
      judgment:
        "简单应用容易，企业部署要认真处理权限、数据、模型成本和运维。"
    },
    {
      name: "Open WebUI",
      repo: "open-webui/open-webui",
      url: "https://github.com/open-webui/open-webui",
      stars: "138k+",
      difficulty: "中",
      image:
        "https://opengraph.githubassets.com/github-hot-projects-weekly/open-webui/open-webui",
      imagePath: "assets/images/2026-W21-open-webui.png",
      imagePrompt:
        "A self-hosted AI chat dashboard for an internal company assistant, multiple model options, team chat sidebar, knowledge base search, modern enterprise UI, 16:9, no text",
      does:
        "Open WebUI 是一个自托管 AI 聊天界面。可以接 Ollama，也可以接 OpenAI 兼容接口。",
      strong:
        "它适合做企业内部 AI 入口。你有模型，它给你一个好用的网页前台。",
      fit:
        "适合想搭内部 AI 助手的团队，也适合个人本地 AI 工作台用户。适合已经有模型 API 或 Ollama、但缺统一入口的场景。",
      judgment:
        "Docker 跑起来不难，真正麻烦的是用户权限、数据存储和模型配置。"
    },
    {
      name: "LangChain",
      repo: "langchain-ai/langchain",
      url: "https://github.com/langchain-ai/langchain",
      stars: "137k+",
      difficulty: "中高",
      image:
        "https://opengraph.githubassets.com/github-hot-projects-weekly/langchain-ai/langchain",
      imagePath: "assets/images/2026-W21-langchain.png",
      imagePrompt:
        "A technical diagram style illustration of an LLM application framework connecting models, tools, memory, retrieval, and agents, clean developer documentation style, 16:9, no text",
      does:
        "LangChain 是做 LLM 应用和 Agent 的开发框架。它帮你把模型、工具、检索、记忆、工作流接起来。",
      strong:
        "生态大，资料多，适合做复杂 AI 应用。但它不是最轻的工具。",
      fit:
        "适合 AI 工程师、后端研发、需要深度定制的团队。适合 Dify 这类平台不够灵活，或者要把 AI 能力深度接进业务系统的场景。",
      judgment:
        "灵活，但容易写复杂。小团队别一开始就把架构做太重。"
    }
  ],
  closing:
    "想快速落地，先看 Ollama、Open WebUI、Dify。想研究 Agent 架构，再看 AutoGPT 和 LangChain。别只看 Star，真正要用还要看 license、更新频率、部署成本、数据安全和团队维护能力。"
};
