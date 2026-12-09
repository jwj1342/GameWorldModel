// code_agent.mjs — 向 OpenRouter 上的模型要一次回答，以及把它给的改动应用到源码上。
// 把同步循环学到的改动写回源码（consolidate.mjs）和居民闭环（resident_loop.mjs）共用。
import fs from 'node:fs';
import path from 'node:path';

/** 每月重置的那把 key。只在进程里用，不打印、不写进任何产物。 */
export function openrouterKey() {
  return fs.readFileSync(path.join(process.env.HOME, '.config/gwm-bench/openrouter_api_key_monthly'), 'utf8').trim();
}

export async function ask(model, messages, key, effort = 'high') {
  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages, max_tokens: 64000, reasoning: { effort }, stream: true, usage: { include: true } }),
  });
  if (!response.ok) throw new Error(`模型接口返回 ${response.status}：${(await response.text()).slice(0, 300)}`);
  const decoder = new TextDecoder();
  let pending = '', text = '', usage = null, finish = null;
  for await (const chunk of response.body) {      // 流式读：长请求不流式的话，等响应头就可能超时
    pending += decoder.decode(chunk, { stream: true });
    const lines = pending.split('\n');
    pending = lines.pop();
    for (const line of lines) {
      if (!line.startsWith('data: ') || line.startsWith('data: [DONE]')) continue;
      const event = JSON.parse(line.slice(6));
      if (event.error) throw new Error(`模型接口报错：${JSON.stringify(event.error).slice(0, 300)}`);
      text += event.choices?.[0]?.delta?.content ?? '';
      finish = event.choices?.[0]?.finish_reason ?? finish;
      usage = event.usage ?? usage;
    }
  }
  return { text, usage, finish };
}

/** 回答里的那一个 JSON 对象。 */
export function parseJson(text) {
  return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
}

/** 改动按顺序应用，每条的 find 在应用它的那一刻必须正好出现一次。 */
export function applyEdits(source, edits) {
  for (const [i, edit] of edits.entries()) {
    const count = source.split(edit.find).length - 1;
    if (count !== 1) throw new Error(`edit ${i + 1}: "find" occurs ${count} times in the file at the time it is applied (must be exactly once)`);
    source = source.replace(edit.find, () => edit.replace);
  }
  return source;
}
