import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import {
  appendLog,
  MAX_ACTIVE_PER_USER,
  MAX_GOAL_MAX,
  MAX_GOAL_MIN,
  MAX_INPUT_BYTES,
  MAX_INPUTS,
  nextRunAt,
  type MaxLog,
  type MaxNote,
} from "@/lib/maxCore";
import { employeeLabel, splitHandoffs } from "@/lib/maxEmployees";

const Input = z.object({
  name: z.string().regex(/^[\w][\w .\-]{0,80}\.[a-z0-9]{1,5}$/i),
  path: z.string().max(300),
  mime: z.string().max(120),
  size: z.number().int().positive().max(MAX_INPUT_BYTES),
});

const Body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    goal: z.string().trim().min(MAX_GOAL_MIN).max(MAX_GOAL_MAX),
    parentId: z.string().uuid().optional(),
    conversationId: z.string().uuid().optional(),
    goalId: z.string().uuid().optional(),
    inputs: z.array(Input).max(MAX_INPUTS).optional(),
  }),
  z.object({
    action: z.literal("steer"),
    id: z.string().uuid(),
    text: z.string().trim().min(2).max(600),
  }),
  z.object({
    action: z.literal("repeat"),
    id: z.string().uuid(),
    repeat: z.enum(["daily", "weekly"]).nullable(),
  }),
  z.object({ action: z.literal("tick"), id: z.string().uuid() }),
  z.object({ action: z.literal("cancel"), id: z.string().uuid() }),
  z.object({ action: z.literal("pause"), id: z.string().uuid() }),
  z.object({ action: z.literal("resume"), id: z.string().uuid() }),
  z.object({ action: z.literal("share"), id: z.string().uuid(), on: z.boolean() }),
  z.object({ action: z.literal("propose"), id: z.string().uuid() }),
  z.object({ action: z.literal("post"), id: z.string().uuid(), url: z.string().url().max(600) }),
  z.object({ action: z.literal("alerts"), op: z.enum(["status", "link", "off"]) }),
  z.object({
    action: z.literal("google"),
    op: z.enum(["status", "start", "off"]),
    app: z.enum(["google_mail", "google_calendar", "google_drive"]).optional(),
  }),
  z.object({
    action: z.literal("mail_send"),
    id: z.string().uuid(),
    to: z.string().email().max(200),
    subject: z.string().min(1).max(200),
    body: z.string().min(1).max(8000),
  }),
  z.object({
    action: z.literal("google_run"),
    id: z.string().uuid().optional(),
    tool: z.string().max(60),
    args: z.record(z.string(), z.unknown()),
  }),
  z.object({
    action: z.literal("push"),
    token: z
      .string()
      .min(20)
      .max(4096)
      .regex(/^[\w:\-.]+$/),
    platform: z.enum(["android", "ios", "web"]),
  }),
]);

/** MAX tasks: start (AURA Ultra/admin), advance while the page is open, and cancel. */
export const Route = createFileRoute("/api/max")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { getRequestUser } = await import("@/lib/requestAuth.server");
        const user = await getRequestUser(request);
        if (!user) return Response.json({ error: "Sign in to use MAX." }, { status: 401 });
        const parsed = Body.safeParse(await request.json().catch(() => null));
        if (!parsed.success)
          return Response.json(
            { error: "Please describe the task in at least a few words." },
            { status: 400 },
          );
        const body = parsed.data;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const eng = await import("@/lib/maxEngine.server");

        if (body.action === "create") {
          const workspace = await import("@/lib/auraMaxWorkspace.server");
          try {
            if (!(await workspace.validateWorkspaceLinks(user, body.conversationId, body.goalId)))
              return Response.json(
                { error: "That conversation or goal was not found." },
                { status: 404 },
              );
          } catch {
            return Response.json(
              { error: "Your workspace is unavailable. Try again." },
              { status: 503 },
            );
          }
          const paused = await (
            await import("@/lib/appSettings.server")
          ).featurePaused("max_enabled");
          if (paused) return Response.json({ error: paused }, { status: 503 });
          const { isAdminRequest } = await import("@/lib/requestGuard.server");
          if (!(await isAdminRequest(request))) {
            const { data: sub } = await user.sb
              .from("aura_subscriptions")
              .select("id")
              .eq("status", "active")
              .in("plan", ["ultra", "flash"])
              .gt("current_period_end", new Date().toISOString())
              .limit(1)
              .maybeSingle();
            if (!sub) {
              // Launch trial: free users get a few MAX tasks a day.
              const { consumeTrial } = await import("@/lib/usage.server");
              const t = await consumeTrial(user.userId, "max");
              if (!t.ok) return Response.json({ error: t.error }, { status: t.status });
            }
          }
          const { count } = await supabaseAdmin
            .from("max_tasks")
            .select("id", { count: "exact", head: true })
            .eq("user_id", user.userId)
            .in("status", ["queued", "running"]);
          if ((count ?? 0) >= MAX_ACTIVE_PER_USER)
            return Response.json(
              {
                error: `MAX already has ${MAX_ACTIVE_PER_USER} tasks running. Wait for one to finish or cancel it.`,
              },
              { status: 429 },
            );
          // A task about the user's own mail/calendar/files needs that app connected first (no fake web answers).
          {
            const { neededGoogleApps } = await import("@/lib/maxCore");
            const g = await import("@/lib/appUserConnections.server");
            const ready = g.googleReady();
            const have = await g.connectedGoogleApps(user.userId);
            const missing = neededGoogleApps(body.goal).filter(
              (id) => ready.includes(id) && !have.includes(id),
            );
            if (missing.length)
              return Response.json(
                { error: "Connect the app first.", needApps: missing },
                { status: 409 },
              );
          }
          // A follow-up may only continue one of the caller's own tasks.
          let parent_id: string | null = null;
          if (body.parentId) {
            const { data: parent } = await user.sb
              .from("max_tasks")
              .select("id")
              .eq("id", body.parentId)
              .maybeSingle();
            if (!parent)
              return Response.json({ error: "That earlier task wasn't found." }, { status: 404 });
            parent_id = parent.id;
          }
          // Attached files must sit in the caller's own private upload folder.
          const inputs = (body.inputs ?? []).filter(
            (f) => f.path.startsWith(`${user.userId}/inputs/`) && !f.path.includes(".."),
          );
          if ((body.inputs?.length ?? 0) !== inputs.length)
            return Response.json(
              { error: "One of the attached files isn't yours." },
              { status: 400 },
            );
          const linking = !!(body.conversationId || body.goalId);
          const { data: task, error } = await supabaseAdmin
            .from("max_tasks")
            .insert({
              user_id: user.userId,
              goal: body.goal,
              parent_id,
              inputs: inputs as never,
              ...(linking ? { status: "cancelled" } : {}),
            })
            .select("*")
            .single();
          if (error || !task)
            return Response.json({ error: "Couldn't start the task." }, { status: 500 });
          try {
            await workspace.saveTaskWorkspace(user, task.id, body.conversationId, body.goalId);
          } catch {
            await user.sb.from("max_tasks").delete().eq("id", task.id).eq("user_id", user.userId);
            return Response.json(
              { error: "Could not save the conversation. No work was started." },
              { status: 503 },
            );
          }
          let ready = task;
          if (linking) {
            const { data, error: queueError } = await user.sb
              .from("max_tasks")
              .update({ status: "queued" })
              .eq("id", task.id)
              .eq("user_id", user.userId)
              .select("*")
              .single();
            if (queueError || !data)
              return Response.json(
                { error: "Could not queue the task. No work was started." },
                { status: 503 },
              );
            ready = data;
          }
          const background = await eng.sendMaxEvent(task.id);
          return Response.json({ task: ready, background });
        }

        if (body.action === "google") {
          const g = await import("@/lib/appUserConnections.server");
          if (body.op === "status")
            return Response.json({
              ready: g.googleReady(),
              connected: await g.connectedGoogleApps(user.userId),
            });
          if (!body.app || !g.googleReady().includes(body.app))
            return Response.json({ error: "That Google app isn't set up yet." }, { status: 409 });
          if (body.op === "off") {
            const key = await g.getConnectionKeyForUser(user.userId, body.app);
            if (key && !key.startsWith(g.DIRECT_PREFIX)) {
              const { disconnectAppUser } = await import("@/integrations/lovable/appUserConnector");
              await disconnectAppUser({
                gatewayBaseUrl: g.GATEWAY_BASE_URL,
                connectionAPIKey: key,
                connectorId: body.app,
              }).catch((e) => console.error("[google] disconnect", e));
            }
            await g.deleteConnection(user.userId, body.app);
            return Response.json({ ok: true });
          }
          if (g.directGoogle())
            return Response.json({
              url: g.googleAuthUrl(body.app, await g.makeReturnState(user.userId, body.app)),
            });
          const origin =
            new URL(request.url).hostname === "localhost" && request.headers.get("x-forwarded-host")
              ? `https://${request.headers.get("x-forwarded-host")}`
              : new URL(request.url).origin;
          const { authorizeAppUserOAuth } = await import("@/integrations/lovable/appUserConnector");
          const { authorizationUrl } = await authorizeAppUserOAuth({
            gatewayBaseUrl: g.GATEWAY_BASE_URL,
            connectorId: body.app,
            appUserId: user.userId,
            clientAPIKey: g.clientKey(body.app)!,
            returnUrl: `${origin}/api/oauth/google/return/${await g.makeReturnState(user.userId, body.app)}`,
            credentialsConfiguration: { scopes: g.GOOGLE_SCOPES[body.app] },
          });
          return Response.json({ url: authorizationUrl });
        }
        if (body.action === "google_run") {
          // Runs one changing Google action the user just approved on a MAX suggestion card.
          const { GOOGLE_TOOLS, runGoogleTool } = await import("@/lib/googleTools.server");
          const tool = GOOGLE_TOOLS.find((t) => t.name === body.tool && !t.readOnly);
          if (!tool) return Response.json({ error: "Unknown Google action." }, { status: 400 });
          if (body.id && body.tool === "gmail_send") {
            const { sendApprovedMaxGoogleMail } = await import("@/lib/auraMaxMailApproval.server");
            const result = await sendApprovedMaxGoogleMail(user, supabaseAdmin, body.id, body.args, (args) => runGoogleTool(user.userId, tool, args));
            return result.ok ? Response.json({ text: result.text }) : Response.json({ error: result.error, canFallback: result.canFallback }, { status: result.status });
          }
          try {
            return Response.json({ text: await runGoogleTool(user.userId, tool, body.args) });
          } catch (e) {
            const m = e instanceof Error ? e.message : "";
            return Response.json(
              {
                canFallback: m === "reconnect_required" || m === "not_connected",
                error:
                  m === "reconnect_required" || m === "not_connected"
                    ? "Reconnect this Google app on the MAX page."
                    : `Google couldn't do that. ${m.slice(0, 160)}`,
              },
              { status: 502 },
            );
          }
        }
        if (body.action === "mail_send") {
          // Approved email from a MAX task, sent from AURA's own address when the user's Gmail isn't connected.
          const { isAdminRequest } = await import("@/lib/requestGuard.server");
          if (!(await isAdminRequest(request))) {
            const { data: sub } = await user.sb
              .from("aura_subscriptions")
              .select("id")
              .eq("status", "active")
              .in("plan", ["ultra", "flash"])
              .gt("current_period_end", new Date().toISOString())
              .limit(1)
              .maybeSingle();
            if (!sub)
              return Response.json(
                { error: "Sending from MAX is for AURA Ultra subscribers." },
                { status: 403 },
              );
          }
          const { mailAllowed } = await import("@/lib/maxMail");
          const { data: t } = await user.sb
            .from("max_tasks")
            .select("id, status, result")
            .eq("id", body.id)
            .maybeSingle();
          if (!t || t.status !== "done" || !mailAllowed(t.result, body.to))
            return Response.json(
              { error: "MAX can only send emails its own finished task suggested." },
              { status: 403 },
            );
          const { sendMaxMail } = await import("@/lib/maxMail.server");
          const r = await sendMaxMail({
            userId: user.userId,
            replyTo: user.email,
            taskId: t.id,
            to: body.to,
            subject: body.subject,
            body: body.body,
          });
          return r.ok
            ? Response.json({ text: r.text })
            : Response.json({ error: r.error, canFallback: r.status === 503 || r.status === 429 }, { status: r.status });
        }
        if (body.action === "push") {
          // One phone belongs to one account: re-registering moves it to whoever is signed in now.
          await supabaseAdmin
            .from("max_push_tokens")
            .upsert({
              token: body.token,
              user_id: user.userId,
              platform: body.platform,
              updated_at: new Date().toISOString(),
            });
          return Response.json({ ok: true });
        }
        if (body.action === "alerts") {
          if (body.op === "off") {
            await user.sb.from("max_telegram_links").delete().eq("user_id", user.userId);
            return Response.json({ on: false });
          }
          if (body.op === "status") {
            const { data } = await user.sb
              .from("max_telegram_links")
              .select("user_id")
              .eq("user_id", user.userId)
              .maybeSingle();
            return Response.json({
              on: !!data,
              push: !!(process.env.FIREBASE_MESSAGING_API_KEY && process.env.LOVABLE_API_KEY),
            });
          }
          const { alertLink } = await import("@/lib/maxAlerts.server");
          const url = await alertLink(user.userId);
          return url
            ? Response.json({ url })
            : Response.json(
                { error: "Telegram alerts aren't available right now." },
                { status: 503 },
              );
        }

        // tick / cancel: the task must belong to the caller (checked through their own access rights).
        const { data: own } = await user.sb
          .from("max_tasks")
          .select("id,status,notes,log")
          .eq("id", body.id)
          .maybeSingle();
        if (!own) return Response.json({ error: "Task not found." }, { status: 404 });
        if (body.action === "steer") {
          if (!(own.status === "queued" || own.status === "running"))
            return Response.json(
              { error: "This task already finished — ask a follow-up instead." },
              { status: 409 },
            );
          const notes = [
            ...((own.notes as MaxNote[]) ?? []),
            { at: new Date().toISOString(), text: body.text },
          ].slice(-12);
          const log = appendLog(
            (own.log as MaxLog[]) ?? [],
            "lead",
            `New instruction from you: ${body.text}`,
          );
          await supabaseAdmin
            .from("max_tasks")
            .update({ notes: notes as never, log: log as never })
            .eq("id", body.id);
          return Response.json({ ok: true });
        }
        if (body.action === "repeat") {
          await supabaseAdmin
            .from("max_tasks")
            .update({
              repeat: body.repeat,
              next_run_at: body.repeat ? nextRunAt(body.repeat) : null,
            })
            .eq("id", body.id);
          return Response.json({ ok: true });
        }
        if (body.action === "share") {
          // A read-only link to the finished result; turning it off makes the old link stop working.
          if (body.on && own.status !== "done")
            return Response.json({ error: "Only finished tasks can be shared." }, { status: 409 });
          const share_id = body.on ? crypto.randomUUID() : null;
          await supabaseAdmin.from("max_tasks").update({ share_id }).eq("id", body.id);
          return Response.json({ shareId: share_id });
        }
        if (body.action === "propose" || body.action === "post") {
          if (own.status !== "done")
            return Response.json({ error: "Wait for MAX to finish first." }, { status: 409 });
          const { data: t } = await user.sb
            .from("max_tasks")
            .select("goal,result,share_id")
            .eq("id", body.id)
            .single();
          if (!t) return Response.json({ error: "Task not found." }, { status: 404 });
          if (body.action === "propose") {
            const { proposeAppActions } = await import("@/lib/maxApps.server");
            return Response.json(await proposeAppActions(user.userId, t.goal, t.result ?? ""));
          }
          const { webhookTarget, headline } = await import("@/lib/maxCore");
          const target = webhookTarget(body.url);
          if (!target)
            return Response.json(
              { error: "Paste a Slack or Microsoft Teams incoming-webhook link." },
              { status: 400 },
            );
          let share_id = t.share_id;
          if (!share_id) {
            share_id = crypto.randomUUID();
            await supabaseAdmin.from("max_tasks").update({ share_id }).eq("id", body.id);
          }
          const text = `MAX result — ${employeeLabel(t.goal).slice(0, 160)}\n${headline(splitHandoffs(t.result ?? "").report, 500)}\nRead it: https://auramax.space/max/share/${share_id}`;
          const payload =
            target === "slack"
              ? { text }
              : {
                  type: "message",
                  text,
                  attachments: [
                    {
                      contentType: "application/vnd.microsoft.card.adaptive",
                      content: {
                        type: "AdaptiveCard",
                        version: "1.4",
                        $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
                        body: [{ type: "TextBlock", text, wrap: true }],
                      },
                    },
                  ],
                };
          const r = await fetch(body.url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            redirect: "error",
            signal: AbortSignal.timeout(8000),
          }).catch(() => null);
          if (!r || !r.ok)
            return Response.json(
              {
                error: `${target === "slack" ? "Slack" : "Teams"} didn't accept it — check the webhook link.`,
              },
              { status: 502 },
            );
          return Response.json({ ok: true, shareId: share_id });
        }
        if (body.action === "pause" || body.action === "resume") {
          const { data: mine } = await user.sb
            .from("max_tasks")
            .select("id")
            .eq("id", body.id)
            .maybeSingle();
          if (!mine) return Response.json({ error: "Task not found." }, { status: 404 });
          const { PAUSE_MS } = await import("@/lib/maxCore");
          // Pausing waits out a running step (its lease) is fine: the step's save clears the lease, so re-apply after it.
          await supabaseAdmin
            .from("max_tasks")
            .update({
              lease_until:
                body.action === "pause" ? new Date(Date.now() + PAUSE_MS).toISOString() : null,
            })
            .eq("id", body.id)
            .in("status", ["queued", "running"]);
          if (body.action === "resume") await eng.sendMaxEvent(body.id);
          return Response.json({ ok: true });
        }
        if (body.action === "cancel") {
          await supabaseAdmin
            .from("max_tasks")
            .update({
              status: "cancelled",
              lease_until: null,
              updated_at: new Date().toISOString(),
            })
            .eq("id", body.id)
            .in("status", ["queued", "running"]);
          return Response.json({ ok: true });
        }
        const r = await eng.advanceMaxTask(body.id);
        return Response.json(r);
      },
    },
  },
});
