import express from "express";
import { rateLimit } from "express-rate-limit";
import { randomUUID } from "node:crypto";
import { runAgent, resumeApprovedAction } from "./agent.js";
import {
  getConversation,
  saveConversation,
  savePendingApproval,
  clearPendingApproval,
} from "./conversationStore.js";

const app = express();

// Render sits in front of the app as one proxy hop. Without this,
// every visitor looks like the same IP and shares one limit.
// Only trust it on Render — locally there is no proxy to trust.
if (process.env.RENDER) {
  app.set("trust proxy", 1);
}

const chatLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "Too many messages. Please wait a few minutes and try again.",
  },
});

const approvalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: "Too many requests. Please wait a few minutes and try again.",
  },
});

app.use(express.json({ limit: "16kb" }));

app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    message: "AI Agent API is running",
    version: process.env.GIT_SHA ?? "dev",
  });
});

app.get("/", (req, res) => {
  res.json({
    service: "ShopAssist AI API",
    health: "/health",
    version: process.env.GIT_SHA ?? "dev",
  });
});

// Load the conversation history for a session.
// The React frontend uses this when the page is opened or refreshed.
app.get("/conversation/:sessionId", async (req, res) => {
  try {
    const { sessionId } = req.params;

    const conversation = await getConversation(sessionId);

    // MongoDB stores the complete agent history, including
    // system messages and internal tool calls.
    //
    // The UI only needs messages that are actually visible
    // to the customer.
    const messages = (conversation?.messages ?? [])
      .filter(
        (message) =>
          (message.role === "user" || message.role === "assistant") &&
          typeof message.content === "string" &&
          message.content.trim() !== "",
      )
      .map((message) => ({
        role: message.role,
        content: message.content,
      }));

    res.json({
      messages,
      pendingApproval: conversation?.pendingApproval
        ? {
            action: conversation.pendingApproval.action,
            arguments: conversation.pendingApproval.arguments,
          }
        : null,
    });
  } catch (error) {
    console.error("Failed to load conversation:", error);

    res.status(500).json({
      error: "Failed to load conversation.",
    });
  }
});

app.post("/chat", chatLimiter, async (req, res) => {
  const requestId = randomUUID();
  const startedAt = Date.now();
  const trace = (event) =>
    console.log(
      JSON.stringify({ requestId, at: new Date().toISOString(), ...event }),
    );
  trace({ type: "request_start", route: "/chat" });

  try {
    const { sessionId, message } = req.body ?? {};

    if (
      typeof sessionId !== "string" ||
      sessionId.length > 128 ||
      typeof message !== "string" ||
      message.length > 2000 ||
      !message.trim()
    ) {
      return res.status(400).json({
        error: "A valid sessionId and non-empty message are required.",
      });
    }

    // Load the conversation history from MongoDB.
    // If this is a new session, there will be no stored conversation.
    const conversation = await getConversation(sessionId);

    if (conversation?.pendingApproval) {
      return res.status(409).json({
        error: "Resolve the pending approval before sending another message.",
      });
    }

    const messages = conversation?.messages;

    // Run the agent using the stored conversation history.
    const result = await runAgent(message, messages, { onEvent: trace });

    // Save the updated conversation back to MongoDB.
    if (result.messages) {
      await saveConversation(sessionId, result.messages);
    }

    // If the agent paused because a sensitive action needs approval,
    // store the exact action on the server.
    //
    // The browser can display this information, but the server remains
    // the source of truth for what will eventually be executed.
    if (result.requiresApproval) {
      await savePendingApproval(sessionId, {
        action: result.action,
        arguments: result.arguments,
        toolCallId: result.toolCallId,
      });
    }

    res.json({
      success: result.success,
      message: result.message ?? "",
      requiresApproval: result.requiresApproval ?? false,

      // Send these only when the agent is waiting for
      // human approval of a sensitive action.
      action: result.action ?? null,
      arguments: result.arguments ?? null,
      toolCallId: result.toolCallId ?? null,
    });
    trace({
      type: "request_success",
      durationMs: Date.now() - startedAt,
      success: result.success,
      requiresApproval: Boolean(result.requiresApproval),
    });
  } catch (error) {
    trace({
      type: "request_failure",
      durationMs: Date.now() - startedAt,
      errorName: error.name,
    });

    res.status(500).json({
      error: "The agent failed to process the request.",
    });
  }
});

// Resume an agent action after the human explicitly approves it.
app.post("/approval", approvalLimiter, async (req, res) => {
  try {
    const { sessionId } = req.body ?? {};

    if (
      typeof sessionId !== "string" ||
      !sessionId.trim() ||
      sessionId.length > 128
    ) {
      return res.status(400).json({
        error: "Session ID is required.",
      });
    }

    // Load the conversation and the pending approval stored
    // by the server when the agent paused.
    const conversation = await getConversation(sessionId);

    if (!conversation) {
      return res.status(404).json({
        error: "Conversation not found.",
      });
    }

    if (!conversation.pendingApproval) {
      return res.status(400).json({
        error: "There is no pending approval for this conversation.",
      });
    }

    const {
      action,
      arguments: arguments_,
      toolCallId,
    } = conversation.pendingApproval;

    // Resume the interrupted agent run using the action that
    // the server previously stored.
    const result = await resumeApprovedAction(
      conversation.messages,
      action,
      arguments_,
      toolCallId,
    );

    // Save the completed conversation.
    await saveConversation(sessionId, result.messages);

    // The approval has now been consumed, so remove it.
    await clearPendingApproval(sessionId);

    res.json({
      success: result.success,
      message: result.message,
    });
  } catch (error) {
    console.error("Approval failed:", error);

    res.status(400).json({
      error: error.message,
    });
  }
});

// Reject a pending sensitive action.
//
// The action is not executed. We simply remove the pending
// approval from the server-side conversation state.
app.post("/approval/reject", approvalLimiter, async (req, res) => {
  try {
    const { sessionId } = req.body ?? {};

    if (
      typeof sessionId !== "string" ||
      !sessionId.trim() ||
      sessionId.length > 128
    ) {
      return res.status(400).json({
        error: "Session ID is required.",
      });
    }

    // Make sure the conversation actually exists.
    const conversation = await getConversation(sessionId);

    if (!conversation) {
      return res.status(404).json({
        error: "Conversation not found.",
      });
    }

    // Remove the pending action without executing it.
    await clearPendingApproval(sessionId);

    res.json({
      success: true,
      message: "The pending action was rejected.",
    });
  } catch (error) {
    console.error("Approval rejection failed:", error);

    res.status(500).json({
      error: "Failed to reject the pending action.",
    });
  }
});

const PORT = process.env.PORT ?? 3000;

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
