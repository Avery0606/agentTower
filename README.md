# AgentTower

AgentTower 是一座由 Agent 驱动的 3D 办公楼。Boss 可以在空楼层建队，从模板选人或用提示词创建 Agent，点击 Leader 或员工对话，查看工具、技能和上下文用量，审批操作并打开交付物。`demo/` 里的视频记录了目标体验。

## 架构决定

采用**单仓库、前后端分离、后端模块化单体**。Web 和 API 可以独立开发、构建与部署。第一版由一个 Python 应用承载 API 和运行器，运行器可以在命令行独立验证，后续可用相同业务接口独立启动工作进程。

| 部分 | 选择 | 职责 |
| --- | --- | --- |
| Web | Vue 3、TypeScript、Vite、Three.js | Vue 管理建队表单、聊天、员工详情和审批面板。Three.js 渲染办公楼，处理楼层悬浮、角色点击和动画。[Three.js Raycaster](https://threejs.org/docs/pages/Raycaster) |
| API | Python、FastAPI、HTTP、SSE | 接收建队、发消息、审批等命令，读取快照，向浏览器推送进度。[FastAPI SSE 文档](https://fastapi.tiangolo.com/tutorial/server-sent-events/) |
| Agent 运行器 | 手写 Python | 实现模型调用循环、工具注册与执行、上下文组装和记忆策略。每一步可以通过替换模型接口来独立验证。 |
| 持久化 | PostgreSQL、SQLAlchemy、Alembic | 在可恢复的 MVP 引入。持久化业务状态、运行检查点、事件和产物索引。数据库表结构通过迁移版本管理。[Alembic 文档](https://alembic.sqlalchemy.org/en/latest/tutorial.html) |

## 目标目录

目录随课程实现逐步建立。第一课从 `apps/api` 开始。

```text
agentTower/
├── apps/
│   ├── web/
│   │   ├── public/                  # 场景模型、贴图等静态资源
│   │   └── src/
│   │       ├── scene/               # 楼层、工位、角色、镜头和动画
│   │       ├── features/            # 建队、对话、员工详情、审批、交付
│   │       └── api/                 # HTTP 请求、快照和事件订阅
│   └── api/
│       ├── src/agent_tower/
│       │   ├── cli.py               # 课程入口，从命令行运行 Agent
│       │   ├── main.py              # FastAPI 应用入口，组装依赖
│       │   ├── http/                # API 路由、请求响应和 SSE
│       │   ├── tower/               # 团队与成员、任务、审批和交付规则
│       │   ├── agent_runtime/       # Agent loop、工具注册、上下文和记忆
│       │   └── adapters/            # 模型服务、数据库、产物存储
│       ├── migrations/              # PostgreSQL 表结构迁移
│       └── tests/                   # 运行器和关键协作流程的验证
├── demo/                            # 概念演示视频
└── README.md
```

`http` 把用户动作交给 `tower`，由 `tower` 决定谁接任务、哪一步需要审批以及如何交付。`agent_runtime` 执行单个 Agent 的步骤，可以脱离办公楼和 FastAPI 运行。`adapters` 负责连接外部模型服务和存储，第一课的模型服务从这里接入。

## Vue 与 3D 场景的边界

Vue 组件在挂载时初始化画布，卸载时停止动画循环、移除监听并释放 Three.js 资源。Three.js 负责每帧更新镜头和角色位置。场景用 `Raycaster` 找到鼠标指向的楼层或员工，把对应 ID 交给 Vue。Vue 根据 ID 打开建队入口、对话框或员工详情，并把新的业务状态交还给场景。[Vue 生命周期](https://vuejs.org/api/composition-api-lifecycle) · [Three.js WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer)

## 从一次点击到工位动画

```mermaid
flowchart LR
    Boss[Boss 和 3D 办公楼] -->|HTTP 命令| API[FastAPI]
    API --> Tower[团队协作]
    Tower --> Run[Agent 运行器]
    Run -->|模型调用和工具结果| Tower
    Tower -->|状态与进度记录| DB[(PostgreSQL)]
    DB -->|快照与增量事件| API
    API -->|HTTP 快照与 SSE 推送| Boss
```

Boss 派活后，服务器登记任务，运行器继续执行。浏览器打开时读取状态快照和与之对应的事件游标，再通过 SSE 跟进。断线后按游标补齐，事件过期时重新取快照。`TaskAssigned` 让角色走回工位，`ApprovalRequested` 让工位出现待审批提示，`ArtifactReady` 让对话里出现产物卡片。角色移动和镜头过渡由浏览器完成，员工接到任务后即可开始执行。开发 3D 场景时，也可以用一组快照和示例事件预览同样的互动。[FastAPI SSE 重连说明](https://fastapi.tiangolo.com/tutorial/server-sent-events/#resuming-with-last-event-id)

Agent 定义保存角色提示词、模板来源、可用工具和 Skills。工具是运行器可以执行的程序，Skills 是 Agent 可以应用的工作指引。员工详情展示本次运行实际选用的模型、工具和上下文用量。上下文占用取本次组装的模型输入与所用模型窗口的比值，注明 token 数是服务商返回还是本地估算。用量可以触发头顶提示和角色动画，也随模型调用记录保存，便于以后定位成本和延迟。

## 什么时候接数据库

**第一课用内存，可恢复的 MVP 用 PostgreSQL。** 单次模型调用和早期工具循环可以在一个命令行进程里完成。等到要保存建好的团队，或者让待审批任务在服务重启后还能接着跑，就接入 PostgreSQL。

- **业务数据**保存工作空间、楼层、团队、Agent 定义、会话、任务和产物索引。一个团队对应一个已入驻楼层，协作范围在团队内。
- **运行数据**保存 Agent 的运行、步骤、工具调用、审批和事件。`Task` 表示用户交给团队的工作，`Run` 表示 Agent 的一次执行。要求审批时，把待执行工具与参数、可恢复检查点和审批记录一起写入，再暂停运行。批准时，同一个数据库事务记录决定并把运行放回待执行状态。执行过程按运行和步骤去重，外部操作重试时使用工具支持的幂等键。
- **Agent 记忆**从有权限的消息和工具结果中选择需要的内容，按 token 预算组装输入。选择和裁剪规则由 Agent 运行器实现。初期用现有的关系数据即可。
- **产物**由存储接口保存文件内容，本地演示使用文件目录，部署后可接对象存储。数据库保存归属、名称和存储引用。

MVP 的验收场景是建队、派活、让一次工具操作进入待审批、重启服务、批准后继续运行并打开产物。

## 教学路线与扩展顺序

| 阶段 | 做出什么 | 理解什么 |
| --- | --- | --- |
| 1. 一次模型调用 | 命令行发送一条消息，看到回复和可用的用量数据 | 请求、响应、模型配置和 API 错误 |
| 2. 一个手写 Agent | 注册一个无副作用的工具，完成模型选工具、执行、回填结果的循环 | Agent loop、工具参数、上下文和停止条件 |
| 3. 一个可恢复的团队流程 | Leader 派工，员工调用工具，Boss 审批并领取产物 | 持久化、状态机、检查点、权限和重试 |
| 4. 一层真实运行的办公楼 | 3D 里建队、对话、查看工具与上下文，角色响应运行事件 | Three.js 交互、前后端协议、部署和观测 |

公开部署前按 `workspace_id` 校验查询、命令、产物和事件订阅的访问范围。容量规划关注同时在线数、每秒启动的运行数、模型配额与成本、排队和完成时延。执行量增长时，优先把运行器作为独立工作进程扩容，使用持久化任务队列和每工作空间的并发配额。静态前端和场景资源可单独部署，随流量使用 CDN。[Vite 生产构建文档](https://vite.dev/guide/build.html)
