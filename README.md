# AgentTower

AgentTower 是一个以 3D 办公楼为界面的多 Agent 协作项目，目标工作流覆盖团队组建、任务委派、审批和交付。

当前 Web 版本支持浏览和加建楼层、在空楼层命名建队，以及在团队办公区添加 Agent 工位。团队入驻时加载茶水间、会议室和休息室。楼层、团队与 Agent 记录仅保留在当前页面。

## 本地开发

需要 Node.js 22.12 或更新版本，以及支持 WebGL 2 的浏览器。

```sh
cd apps/web
npm ci
npm run dev
```

打开终端显示的地址。运行 `npm run build` 检查类型并生成 `apps/web/dist/`。

## 架构

项目采用单仓库，Web 和 API 可独立开发与部署。前端代码位于 `apps/web/`，概念演示位于 `demo/`。

| 模块 | 技术 | 职责 |
| --- | --- | --- |
| Web | Vue 3、TypeScript、Vite、Three.js | Vue 管理界面和楼层状态，Three.js 管理镜头、点选与动画 |
| API（计划） | Python、FastAPI、HTTP、SSE | 处理业务命令，通过状态快照和增量事件同步进度 |
| Agent 运行器（计划） | Python | 执行模型调用、工具、上下文管理和记忆策略 |
| 持久化（计划） | PostgreSQL、SQLAlchemy、Alembic | 保存业务状态、运行检查点、审批、事件与产物索引 |
