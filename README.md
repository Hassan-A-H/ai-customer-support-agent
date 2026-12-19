# ShopAssist AI

ShopAssist AI helps customers check orders, find products and understand store policies. When a customer asks to cancel an order, the app pauses for human approval before it can change the order.

[![Release v1.0.0](https://img.shields.io/badge/release-v1.0.0-1557b0)](https://github.com/Hassan-A-H/ai-customer-support-agent/releases/tag/v1.0.0)
[![CI/CD](https://github.com/Hassan-A-H/ai-customer-support-agent/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Hassan-A-H/ai-customer-support-agent/actions/workflows/ci.yml)
![React](https://img.shields.io/badge/React-202938?logo=react)
![Node.js](https://img.shields.io/badge/Node.js-26532b?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-303541?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-00684a?logo=mongodb&logoColor=white)

**Quick links** · [Demo](#demo) · [Deployment](#deployment) · [Setup](#setup) · [Backend](#start-the-backend) · [Frontend](#start-the-react-frontend) · [Architecture](#architecture) · [API](#backend-api) · [Tests](#tests) · [Limitations](#current-limitations)

<details>
<summary><strong>Full table of contents</strong></summary>

- **Overview** — [Demo](#demo) · [Deployment](#deployment) · [Project Goal](#project-goal) · [Architecture](#architecture) · [Agent Loop](#agent-loop)
- **Shop operations** — [Tools](#tools) · [Customer Information](#customer-information) · [Order Information](#order-information) · [Product Search](#product-search) · [Policy Search](#policy-search) · [Support Tickets](#support-tickets) · [Order Cancellation](#order-cancellation)
- **Sessions and approvals** — [Human Approval](#human-approval) · [Conversation State](#conversation-state)
- **Policy retrieval** — [Retrieval-Augmented Generation](#retrieval-augmented-generation) · [Embeddings](#embeddings) · [Cosine Similarity](#cosine-similarity) · [Relevance Threshold](#relevance-threshold)
- **Quality and reliability** — [Tests](#tests) · [Retrieval Evaluation](#retrieval-evaluation) · [LLM Provider Fallback](#llm-provider-fallback)
- **API and storage** — [Backend API](#backend-api) · [Database](#database)
- **Stack and files** — [Technology Stack](#technology-stack) · [Frontend](#frontend) · [Backend](#backend) · [AI](#ai) · [Development](#development) · [Project Structure](#project-structure)
- **Installation** — [Setup](#setup) · [Requirements](#requirements) · [Clone the repository](#1-clone-the-repository) · [Install backend dependencies](#2-install-backend-dependencies) · [Install frontend dependencies](#3-install-frontend-dependencies) · [Create the environment file](#4-create-the-environment-file)
- **Local services** — [Start MongoDB](#start-mongodb) · [Generate Policy Embeddings](#generate-policy-embeddings) · [Start the Backend](#start-the-backend) · [Start the React Frontend](#start-the-react-frontend)
- **Examples** — [Example Demo Scenarios](#example-demo-scenarios) · [Policy Question](#1-policy-question) · [Order Lookup](#2-order-lookup) · [Product Search](#3-product-search) · [Support Ticket](#4-support-ticket) · [Sensitive Action](#5-sensitive-action) · [Invalid Cancellation](#6-invalid-cancellation)
- **Project notes** — [Business Impact](#business-impact) · [Security and Reliability Considerations](#security-and-reliability-considerations) · [Current Limitations](#current-limitations) · [Future Improvements](#future-improvements) · [Learning Objectives](#learning-objectives) · [Author](#author)

</details>

## Demo

**[▶ Try the live demo](https://shopassist-8d1l.onrender.com)** · [Download the 57-second demo (MP4, 4.35 MB)](https://github.com/Hassan-A-H/ai-customer-support-agent/releases/download/v1.0.0/ShopAssist-AI-Demo.mp4) · [Release notes](https://github.com/Hassan-A-H/ai-customer-support-agent/releases/tag/v1.0.0) · [Try the example prompts](#example-demo-scenarios)

The first response can take about a minute while the free Render backend wakes up. The demo uses sample shop data and limits requests per IP address. Please use fictional details only.

The recording follows one customer from a return question to an order lookup and a cancellation request. Selecting **Reject** leaves the order unchanged. Select a screenshot to enlarge it.

| [Policy answer](#retrieval-augmented-generation) | [Order lookup](#order-information) | [Cancellation approval](#human-approval) |
| --- | --- | --- |
| [![Return window, packaging requirements and shipping costs for a keyboard](docs/screenshots/01-policy-answer.png)](docs/screenshots/01-policy-answer.png) | [![Order O1001 with shipping status, price and estimated delivery date](docs/screenshots/02-order-lookup.png)](docs/screenshots/02-order-lookup.png) | [![Approval card for order O1001 with Approve and Reject buttons](docs/screenshots/03-cancellation-approval.png)](docs/screenshots/03-cancellation-approval.png) |
| The agent retrieves the return policy and explains who pays for shipping. | The agent looks up order `O1001` and distinguishes an estimate from a confirmed delivery date. | The server holds the request until someone approves or rejects it. |

## Deployment

For the live demo, Render builds the React frontend from `client/` as a static site and forwards `/api/*` requests to the Express backend. MongoDB Atlas stores conversations and pending approvals.

[GitHub Actions](.github/workflows/ci.yml) runs backend tests, frontend lint and a frontend build on pull requests and pushes to `main`. Only a push to `main` that passes these checks can publish and deploy.

1. **Publish.** GitHub Actions pushes the backend and frontend Docker images to GitHub Container Registry with both `latest` and commit SHA tags.
2. **Deploy.** GitHub Actions triggers a Render deploy of the backend image tagged with that commit SHA.
3. **Verify.** The deploy job polls [`/health`](https://shopassist-backend-uaod.onrender.com/health) until `version` matches the pushed SHA. This confirms which backend is live. Frontend behavior and model responses need separate checks.

To roll back the backend, redeploy the image tagged with the previous working commit SHA.

For a local demo, [create the `.env` file](#4-create-the-environment-file) with your provider keys, then run `docker compose up --build` from the repository root. Open [localhost:8080](http://localhost:8080). Compose runs nginx, the Express backend and MongoDB.

## Project Goal

This prototype explores how a small online shop can automate routine support while keeping control of changes to order records. It handles customer and order lookups, product searches, policy questions, support tickets and cancellation requests across multiple chat turns.

The agent loop runs in JavaScript so you can follow each decision from the model response to the tool call and its result. The demo uses sample shop data. See [Current Limitations](#current-limitations) before using it with real customers.

## Architecture

```mermaid
flowchart TD
    UI[React chat] <-->|Messages and decisions| API[Express API]
    API <-->|Session state| DB[(MongoDB)]
    API <-->|Requests and results| Agent[Node.js agent]
    Agent <-->|Model calls| Providers[LLM providers]
    Agent <-->|Tool calls and results| Tools[Application tools]
    Tools --> Records[Shop records]
    Tools --> Search[Policy retrieval]
```

| Layer | Responsibility |
| --- | --- |
| React and Vite | Display the conversation and approval card, then send requests through `/api/`. |
| Express | Route messages, load session state and handle approval decisions in [server.js](server.js). |
| Node.js agent | Handle model responses, dispatch registered tools and pause cancellations in [agent.js](agent.js). |
| Provider layer | Call a configured model and normalize the response in [llm/generate.js](llm/generate.js). |
| Tools and retrieval | Read shop records, search indexed policies and apply permitted changes. |
| Storage | Keep sessions and pending approvals in MongoDB, and store sample business records in JSON files. |

## Agent Loop

1. The server loads the conversation. An explicit request such as “Cancel order O1001” can go directly to the approval step.
2. For other requests, the agent sends the conversation and tool definitions to a configured language model.
3. The model returns an answer or requests a tool. The agent checks the tool name and parses its arguments. Unknown tools and malformed JSON produce error results.
4. The application executes ordinary tools and feeds their results back to the model. A cancellation pauses for [human approval](#human-approval).
5. The loop ends with an answer or stops after ten iterations. For successful ticket creation and cancellation, the application builds the response directly from the tool result.

## Tools

The six shop tools below handle customer requests. The registry also includes `calculate`, `get_current_time` and `get_weather`.

### Customer Information

`get_customer` looks up a customer by ID.

### Order Information

`get_order` reads a specific order, including its status, product, price and estimated delivery date.

### Product Search

`search_products` searches the catalog by product name, category or keyword.

### Policy Search

`search_policy` retrieves relevant policy passages using [semantic search](#retrieval-augmented-generation).

### Support Tickets

`create_support_ticket` writes a customer issue to `data/tickets.json`. The confirmation includes the ticket ID, customer, order, subject, description, status and creation time.

### Order Cancellation

`cancel_order` can change an order from `processing` to `cancelled` only after approval.

## Human Approval

Both explicit cancellation requests and model requests for `cancel_order` pause before execution. The server saves the proposed action and its arguments in MongoDB. The browser displays the pending decision. The server rejects new chat messages for that session until the user resolves the request.

| Decision | Server behavior |
| --- | --- |
| **Reject** | Clear the pending action without calling the cancellation tool. The order stays unchanged. |
| **Approve** | Load the saved action and check the order. Only a `processing` order can change to `cancelled`. A missing or ineligible order returns a tool error. |

The card asks for permission. It does not establish that the order is eligible. The prototype also lacks authentication and role checks, so it cannot verify who makes the decision.

## Conversation State

MongoDB stores messages, pending approval information and the last update time under a session ID. When a browser reloads a conversation, the server can restore both the chat history and an unresolved approval. See [conversationStore.js](conversationStore.js).

[↑ Back to top](#shopassist-ai)

## Retrieval-Augmented Generation

ShopAssist AI uses retrieval-augmented generation (RAG) to answer questions about returns, refunds, shipping and cancellations.

1. **Index the policies.** [The indexer](rag/indexDocuments.js) splits `data/policies.json` into paragraphs, embeds each one with Gemini and saves the text and vectors in `data/policyEmbeddings.json`.
2. **Embed the question.** [The retriever](rag/retrieve.js) checks that the index exists before requesting a query embedding. It caches up to 100 query embeddings in memory and evicts the least recently used entry when full.
3. **Rank the results.** [The ranking function](rag/rankPolicies.js) scores each paragraph, filters weak matches, groups the remaining paragraphs by policy and ranks each policy by its best match.
4. **Answer with context.** The policy tool returns up to two policies by default, including their matching passages and scores. The model uses that context to answer the customer.

### Embeddings

An embedding represents text as a numerical vector. “How long can I return a product?” and “What is the return period?” have similar meanings even though the phrasing differs.

### Cosine Similarity

Cosine similarity compares the direction of the question vector with each policy paragraph vector. Higher scores indicate closer matches.

### Relevance Threshold

By default, the retriever discards scores below `0.6`. If no passage qualifies, it returns an empty result. This lets the system decline to match an unrelated question such as “What is the weather today?” to a store policy.

## Tests

After [installing dependencies](#2-install-backend-dependencies), run the offline backend tests from the project root. They use the Node.js test runner and require no live model credentials.

```bash
npm test
```

The suite covers response normalization, retries, fallback, timeouts, sensitive actions, malformed and unknown tool calls, policy ranking, cosine similarity and the embedding cache. In the cache test, six requests with repeated questions require four embedding computations. This measures call count only.

After [installing the frontend dependencies](#3-install-frontend-dependencies), check the client from the same directory.

```bash
npm --prefix client run lint
npm --prefix client run build
```

## Retrieval Evaluation

The live evaluation requires `GEMINI_API_KEY` and a [generated policy index](#generate-policy-embeddings). Embedding requests may incur provider charges.

```bash
npm run eval:rag
```

On 16 December 2026, the [six-case evaluation](rag/evaluateRetrieval.js) tested the retriever on returns, damaged items, refunds, shipping, cancellations and one unrelated weather question.

| Metric | Result | What it measures |
| --- | ---: | --- |
| Top-1 accuracy | 5/5 | The expected policy ranked first. |
| Recall@2 | 5/5 | The expected policy appeared in the first two results. |
| Abstention accuracy | 1/1 | The retriever returned no policy for the weather question. |

[View the queries, retrieved policies and scores](docs/evaluations/rag-2026-12-16.json) · [Tested commit](https://github.com/Hassan-A-H/ai-customer-support-agent/commit/8eede365725aad42dea6f01756cb5ecfac068e99)

The run used `gemini-embedding-2` for query embeddings, nine indexed policy passages, a cosine similarity threshold of `0.6` and up to two policies per query. These results cover retrieval on six fixed examples. Answer quality and performance on unseen customer questions remain unmeasured.

## LLM Provider Fallback

For chat completions, the backend tries configured providers in order, starting with **OpenRouter**, then **Google Gemini**, then **Groq**. It skips missing keys, normalizes provider responses and retries transient failures and timeouts once before moving on. `LLM_PROVIDER_TIMEOUT_MS` sets the timeout per attempt and defaults to 30,000 milliseconds.

The backend writes structured request, provider and tool events to the console. Timing events omit customer prompts and tool arguments. Token counts appear when a provider returns them. The backend does not estimate monetary cost. Policy embeddings still require Gemini regardless of the chat provider.

## Backend API

During development, Vite forwards requests under `/api` to Express and removes that prefix. For example, the browser sends `POST /api/chat` and Express receives `POST /chat`.

| Method | Express route | Purpose |
| --- | --- | --- |
| GET | `/health` | Return the API status and backend version (commit SHA or `dev`). |
| GET | `/conversation/:sessionId` | Load a conversation and any pending approval. |
| POST | `/chat` | Submit a message and run the agent. |
| POST | `/approval` | Resume the saved action for a session. |
| POST | `/approval/reject` | Clear the pending action without executing it. |

## Database

The backend reads `MONGODB_URI` and defaults to `mongodb://localhost:27017` for local development. It stores session state in the `conversations` collection of the `ai_agent` database. The sample shop data lives in `data/customers.json`, `data/orders.json`, `data/policies.json`, `data/products.json` and `data/tickets.json`. Ticket creation and approved cancellations require write access to the corresponding JSON files.

[↑ Back to top](#shopassist-ai)

## Technology Stack

### Frontend

- React
- Vite
- React Markdown with `remark-gfm`
- CSS

### Backend

- Node.js
- Express
- JavaScript
- MongoDB
- Docker

### AI

- LLM tool calling
- OpenRouter
- Google Gemini
- Groq
- Embeddings
- Cosine similarity
- Retrieval-Augmented Generation (RAG)

### Development

- Git
- GitHub
- WSL2
- Linux
- Docker Compose
- GitHub Actions (CI/CD)
- GitHub Container Registry
- Render
- MongoDB Atlas

The agent itself is implemented without LangChain, CrewAI, AutoGen, or another agent framework.

## Project Structure

```text
ai-customer-support-agent/
│
├── .github/workflows/ci.yml
├── compose.yaml
├── Dockerfile
├── client/
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── src/
│   ├── package.json
│   ├── vite.config.js
│   └── ...
│
├── data/
│   ├── customers.json
│   ├── orders.json
│   ├── policies.json
│   ├── policyEmbeddings.json  # committed index included in the backend image
│   ├── products.json
│   └── tickets.json
│
├── docs/
│   └── screenshots/
│
├── llm/
│   ├── generate.js
│   ├── normalize.js
│   └── providers/
│       ├── openrouter.js
│       ├── gemini.js
│       └── groq.js
│
├── rag/
│   ├── documents.js
│   ├── embeddingCache.js
│   ├── embeddings.js
│   ├── indexDocuments.js
│   ├── rankPolicies.js
│   ├── retrieve.js
│   ├── similarity.js
│   ├── evaluateRetrieval.js
│   └── test*.js
│
├── tools/
│   ├── calculate.js
│   ├── cancelOrder.js
│   ├── createSupportTicket.js
│   ├── getCurrentTime.js
│   ├── getCustomer.js
│   ├── getOrder.js
│   ├── getWeather.js
│   ├── requestApproval.js
│   ├── searchPolicy.js
│   └── searchProducts.js
│
├── agent.js
├── conversationStore.js
├── db.js
├── index.js
├── server.js
├── package.json
├── .env.example
└── README.md
```

[↑ Back to top](#shopassist-ai)

## Setup

For an existing checkout with dependencies installed, go directly to [MongoDB](#start-mongodb), [policy embeddings](#generate-policy-embeddings), [backend](#start-the-backend) or [frontend](#start-the-react-frontend).

### Requirements

- Git, Node.js (22.12 or newer recommended) and npm
- A local MongoDB instance, either installed directly or running in Docker
- At least one chat provider key. A Gemini key can cover both chat and policy retrieval.

### 1. Clone the repository

```bash
git clone https://github.com/Hassan-A-H/ai-customer-support-agent.git
cd ai-customer-support-agent
```

### 2. Install backend dependencies

```bash
npm ci
```

### 3. Install frontend dependencies

```bash
npm --prefix client ci
```

### 4. Create the environment file

If you already have a `.env` file, keep it. For a fresh checkout, copy the template from the repository root.

```bash
test -e .env || cp .env.example .env
```

Enter your keys in `.env` and leave unused provider keys empty. Keep the file out of Git.

```dotenv
OPENROUTER_API_KEY=
GEMINI_API_KEY=
GROQ_API_KEY=
LLM_PROVIDER_TIMEOUT_MS=30000
```

## Start MongoDB

By default, the standalone backend expects MongoDB on `localhost:27017`. If your local instance is already listening there, skip to [policy embeddings](#generate-policy-embeddings).

If you use Docker, check for existing containers first.

```bash
docker ps -a --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
```

- **Running on host port 27017** — reuse the existing MongoDB container.
- **Stopped** — if the port is free, start your existing container by its actual name. For example, run `docker start ai-agent-mongodb` if that is its name.
- **New installation** — if you have no existing instance and the name and port are free, create a local container with a persistent volume.

```bash
docker run -d \
  --name ai-agent-mongodb \
  -p 127.0.0.1:27017:27017 \
  -v ai-agent-mongodb-data:/data/db \
  mongo:8
```

## Generate Policy Embeddings

The repository and backend image include the policy index. Run the indexer from the repository root if the index is missing or you change the policies or embedding model. Both indexing and live policy searches use `GEMINI_API_KEY` and may incur API charges.

```bash
node rag/indexDocuments.js
```

The indexer writes the policy paragraphs and their vectors to `data/policyEmbeddings.json`. You can reuse this file across restarts.

## Start the Backend

In the first terminal, run the server from the repository root and leave it running.

```bash
node server.js
```

Open [the health endpoint](http://localhost:3000/health) and check for `"status": "ok"`.

## Start the React Frontend

In a second terminal, start Vite from the repository root.

```bash
npm --prefix client run dev
```

Open the URL Vite prints, usually [http://localhost:5173](http://localhost:5173). Try the [policy question](#1-policy-question) first.

[↑ Back to top](#shopassist-ai)

## Example Demo Scenarios

The [recorded demo](#demo) shows a policy answer, an order lookup and a rejected cancellation. To repeat it without changing shop records, skip the ticket example and choose **Reject** on the approval card.

### 1. Policy Question

> I recently purchased a wireless keyboard. What is your return policy, and will I have to pay for return shipping?

The agent retrieves the return policy and explains the return window, product condition and shipping costs.

### 2. Order Lookup

> Could you check the current status of my order O1001 and provide the price and estimated delivery date?

The agent calls `get_order` and reports the recorded status, price and delivery estimate.

### 3. Product Search

> Do you have any wireless keyboards?

The agent can search the product catalog with `search_products`.

### 4. Support Ticket

> I have a problem with my order O1003. Please create a support ticket.

This example can write a new record to `data/tickets.json`. Skip it when demonstrating read-only lookups.

### 5. Sensitive Action

> Please cancel order O1001.

The application displays an approval card before checking whether the order can be cancelled. Choose **Reject** to dismiss the request and leave the order unchanged.

### 6. Invalid Cancellation

In the supplied sample data, `O1001` has shipped and `O1002` is already cancelled. Neither is eligible for cancellation. Even if a request is approved, [the cancellation tool](tools/cancelOrder.js) returns an error unless the current status is `processing`.

[↑ Back to top](#shopassist-ai)

## Business Impact

A small shop could use this prototype to investigate how much time staff spend on repetitive support requests. Useful measures include the number and share of requests resolved automatically, average resolution time, human intervention rate, tickets created automatically, cost per request, product discovery and conversion rates.

The prototype has no production traffic or measured business outcomes. Revenue and cost savings remain untested.

## Security and Reliability Considerations

The model can propose a tool call. The application decides which tool runs and when. Two controls are especially important for changes to shop data.

- **Cancellation requests** pause for human approval. The server loads the saved request and the tool checks the order status before writing a change.
- **Ticket confirmations** come directly from the tool result, which keeps the ticket ID and status consistent with the saved record. Ticket creation does not require approval.

Use synthetic data for demonstrations. Review the [approval flow](#human-approval), [provider fallback](#llm-provider-fallback) and [offline tests](#tests) for implementation details.

## Current Limitations

- This public demo runs on free-tier hosting with sample data. It has no authentication or role-based access control, so the API cannot verify who approves a pending action. Each IP address can send 20 chat requests and 30 approval or rejection requests per 15 minutes.
- The backend runs as the non-root `node` user. Only `data/tickets.json` and `data/orders.json` are writable among the sample files. The image build checks these permissions. New tickets and order changes are lost when the container is replaced.
- The retrieval evaluation covers only six questions.
- Live chat depends on provider availability and valid credentials. A running MongoDB instance is required for the web app.
- Render captures backend logs and GitHub Actions records build and deployment logs. There is no retained trace dashboard or production monitoring service.
- The recording shows three browser workflows. The offline suite does not exercise the browser, a live database or live model providers end to end.

## Future Improvements

1. Authenticate users and restrict approvals by role.
2. Move sample business data to a production database and evaluate vector storage for larger policy collections.
3. Expand retrieval evaluation and automate end-to-end browser tests.
4. Add a tracing dashboard if the existing logs prove insufficient, then measure support costs and business outcomes.
5. Integrate Shopify or WooCommerce through the existing tool interface.
6. Extend approval workflows to other sensitive actions and explore additional customer support and sales scenarios.

## Learning Objectives

The project implements the agent loop without an agent framework. It explores how a language model selects tools, how the application executes them, how session state survives multiple turns and how human decisions affect sensitive operations.

The retrieval pipeline demonstrates how embeddings, cosine similarity and relevance thresholds work together. The evaluation and regression tests show how to check those decisions independently of the chat interface.

## Author

[Hassan Ahmed](https://github.com/Hassan-A-H) built ShopAssist AI from scratch as an AI agent learning project and hackathon submission.

[↑ Back to top](#shopassist-ai) · [Demo](#demo) · [Setup](#setup)
