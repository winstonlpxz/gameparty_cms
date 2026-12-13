import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { validateGame, OperationError } from "./operations.mjs";
const assert = (ok, msg) => {
  if (!ok) throw new OperationError(msg);
};
export function createStudio(dir, ops, provider, config) {
  const file = dir + "/studio.json",
    queue = [],
    controllers = new Map();
  let jobs = [],
    active = 0;
  try {
    jobs = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  function save() {
    writeFileSync(file + ".tmp", JSON.stringify(jobs), { mode: 0o600 });
    renameSync(file + ".tmp", file);
  }
  for (const job of jobs)
    for (const r of job.results)
      if (!r.done)
        Object.assign(r, { done: true, error: "服务重启，请重新运行" });
  if (jobs.length) save();
  function pump() {
    while (active < 3 && queue.length) {
      const task = queue.shift();
      if (task.result.done) continue;
      active++;
      execute(task).finally(() => {
        active--;
        pump();
      });
    }
  }
  async function execute({ result: r, input, settings, fill, review }) {
    const controller = new AbortController(),
      start = Date.now();
    controllers.set(r.id, controller);
    try {
      r.stage = "生成方案";
      save();
      const response = await provider.plan(
        settings,
        r.model,
        input,
        fill,
        controller.signal,
      );
      if (r.done) return;
      r.ms = Date.now() - start;
      r.tokens = response.usage?.total_tokens;
      assert(
        Array.isArray(response.games) &&
          response.games.length > 0 &&
          response.games.length <= 5,
        "请生成 1–5 个游戏",
      );
      const names = new Set(input.existing);
      r.games = response.games.map((g) => {
        const game = validateGame({
          tags: [],
          voiceScript: [],
          ...g,
          id: randomUUID(),
          homepageImage: null,
          detailImage: null,
        });
        assert(
          game.rules.some((x) => x.trim()),
          "缺少核心玩法",
        );
        assert(!names.has(game.name), "游戏名称重复，请调整需求重试");
        names.add(game.name);
        return game;
      });
      r.stage = "规则审核";
      save();
      const check = await provider.run({
        step: "text-review",
        input: r.games,
        rule: review,
        provider: settings,
        signal: controller.signal,
      });
      if (r.done) return;
      r.review = check.output;
      r.reviewTokens = check.usage?.total_tokens;
      r.stage = "已完成";
    } catch (e) {
      if (!r.done)
        r.error = e instanceof OperationError ? e.message : "处理失败，请重试";
    } finally {
      controllers.delete(r.id);
      r.done = true;
      save();
    }
  }
  return {
    list() {
      const info = provider.info(),tasks=ops.snapshot().tasks;
      return {
        activeTasks:tasks.filter(t=>['running','queued'].includes(t.status)).map(({id,status,image,events,cast,createdAt,steps,provider})=>({id,status,image,events,cast,createdAt,steps,provider:{imageModel:provider.imageModel}})),
        jobs,
        models: info.models,
        defaultModel: info.textModel,
        art: Object.fromEntries(tasks.filter(t=>t.image).map(t=>[t.id,{status:t.status,steps:t.steps.map(s=>s.status),error:t.error,url:t.steps[0]?.status==='succeeded'?t.candidate[t.image.target]:null,roles:t.cast?.roles.map(r=>r.name)}])) ,
        autoAudit:info.autoAudit,ready: info.hasApiKey,
      };
    },
    command(b) {
      assert(b && typeof b === "object", "请求无效");
      const job = jobs.find((j) => j.id === b.id),
        result = job?.results.find((r) => r.id === b.result);
      if (b.action === "cancel") {
        assert(job, "任务不存在");
        for (const r of job.results)
          if (!r.done) {
            r.done = true;
            r.error = "已取消";
            controllers.get(r.id)?.abort();
          }
        save();
        return job;
      }
      if (b.action === "illustrate") {
        assert(result?.adopted && result.games.some(g=>g.id===b.gameId),"请先采用游戏草稿")
        const g=ops.snapshot().games.find(x=>x.id===b.gameId)
        assert(g && g.revision===1 && g.status==="draft","游戏已更新，请从游戏列表选择配图")
        assert(!result.art?.[g.id],"已提交配图，请在游戏列表查看")
        const input={gameId:g.id,content:g.content,revision:g.revision,target:"homepageImage",audit:provider.info().autoAudit??true}
        const plan=ops.imagePlan(input)
        const task=ops.generate({...input,prompt:plan.prompt,castRevision:plan.cast?.revision,configRevision:plan.revision})
        result.art={...result.art,[g.id]:task.id}
        save()
        return job
      }
      if (b.action === "adopt") {
        assert(
          result?.review?.approved && !result.adopted,
          "请选择审核通过且尚未采用的方案",
        );
        ops.import(result.games);
        result.adopted = true;
        save();
        return job;
      }
      assert(
        b.action === "start" &&
          typeof b.prompt === "string" &&
          b.prompt.trim() &&
          b.prompt.length <= 3000,
        "请输入 1–3000 字需求",
      );
      const info = provider.info(),
        settings = provider.settings(),
        cfg = config();
      assert(info.hasApiKey, "请先在模型配置中填写 API Key");
      provider.preflight?.(['text-fill','text-review'])
      const models = b.lab ? b.models : [b.model||settings.textModel];
      assert(
        Array.isArray(models) &&
          models.length >= (b.lab ? 2 : 1) &&
          models.length <= 4 &&
          new Set(models).size === models.length &&
          models.every((m) => info.models.includes(m)),
        "请选择 2–4 个不同模型",
      );
      assert(!b.result || result?.games, "上轮方案不存在");
      assert(
        active + queue.length + models.length <= 16,
        "队列已满，请稍后再试",
      );
      const rule = (id) =>
        cfg.rules.find((r) => r.id === id && r.enabled)?.content;
      const fill = rule("text-fill"),
        review = rule("text-review");
      assert(fill && review, "请启用文本生成和文本审核规则");
      const input = {
        prompt: b.prompt.trim(),
        previous: result?.games,
        existing: ops.snapshot().games.map((g) => g.content.name),
      };
      const next = {
        id: randomUUID(),
        date: Date.now(),
        parent: result?job?.id:undefined,
        lab: !!b.lab,
        prompt: input.prompt,
        count: input.existing.length,
        revision: cfg.revision,
        reviewModel: settings.reviewModel,
        results: models.map((model) => ({
          model,
          id: randomUUID(),
          stage: "排队中",
          done: false,
        })),
      };
      jobs.unshift(next);
      jobs = jobs.filter((j, i) => i < 100 || j.results.some((r) => !r.done));
      save();
      for (const result of next.results)
        queue.push({ result, input, settings, fill, review });
      pump();
      return next;
    },
  };
}
