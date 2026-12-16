// tool_agent.mjs — 一个最小的编码智能体：模型拿着一份文件，用工具改它、跑它，改完交回。
// 模型走 OpenRouter 的工具调用接口。文件只在内存里，工具改的是那个字符串。
import { runScene } from './fix_propagation.mjs';

const TOOLS = [
  { name: 'edit_file', description: 'Replace text in scene.js. old_string must match the file exactly and occur once, unless replace_all is true.',
    parameters: { type: 'object', properties: { old_string: { type: 'string' }, new_string: { type: 'string' }, replace_all: { type: 'boolean' } }, required: ['old_string', 'new_string'] } },
  { name: 'write_file', description: 'Replace the whole of scene.js with new content.',
    parameters: { type: 'object', properties: { content: { type: 'string' } }, required: ['content'] } },
  { name: 'read_file', description: 'Return the current content of scene.js.', parameters: { type: 'object', properties: {} } },
  { name: 'run_scene', description: 'Run scene.js the way the simulator does and list the joint of every panel, or the error if it does not run.',
    parameters: { type: 'object', properties: {} } },
  { name: 'finish', description: 'Hand the file back. Say briefly what you changed and why, and what you left alone and why.',
    parameters: { type: 'object', properties: { explanation: { type: 'string' } }, required: ['explanation'] } },
].map(f => ({ type: 'function', function: f }));

/** 向模型要一步。返回它的整条消息（原样放回对话，推理块也在里面）和用量。接口报错或限流时等一下重试，最多三次。 */
export async function chat(model, messages, key, effort) {
  const body = JSON.stringify({ model, messages, tools: TOOLS, max_tokens: 16000, reasoning: { effort }, usage: { include: true } });
  for (let attempt = 1; ; attempt += 1) {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body,
    });
    const text = await response.text();
    const data = response.ok ? JSON.parse(text) : null;
    if (data?.choices?.[0]?.message) return { message: data.choices[0].message, usage: data.usage };
    if (attempt === 3) throw new Error(`模型接口 ${response.status}：${text.slice(0, 300)}`);
    await new Promise(resolve => setTimeout(resolve, 5000 * attempt));
  }
}

function apply(tool, args, source) {
  if (tool === 'read_file') return { source, reply: source };
  if (tool === 'write_file') return { source: args.content, reply: 'ok' };
  if (tool === 'edit_file') {
    const count = source.split(args.old_string).length - 1;
    if (count === 0) return { source, reply: 'error: old_string does not occur in the file' };
    if (count > 1 && !args.replace_all) return { source, reply: `error: old_string occurs ${count} times; add surrounding text or set replace_all` };
    return { source: source.split(args.old_string).join(args.new_string), reply: `ok, ${count} replacement${count > 1 ? 's' : ''}` };
  }
  if (tool === 'run_scene') {
    try {
      const joints = runScene(source);
      return { source, reply: [...joints].map(([id, j]) => `${id}: ${JSON.stringify(j)}`).join('\n') };
    } catch (error) { return { source, reply: `error: ${error.message}` }; }   // 报错是给模型看的反馈，不是吞掉
  }
  return { source, reply: `error: no tool named ${tool}` };
}

/**
 * 让模型改一次文件。step(messages) 返回 { message, usage }，默认是真模型，测试里换成剧本。
 * 返回改完的文件、交回时的说明、用了几步、花了多少钱、整段对话；没在 maxTurns 步内交回的 finished = false。
 */
export async function editSession({ system, user, source, step, maxTurns = 12, cacheFile = false }) {
  const text = `${user}\n\nCurrent scene.js:\n\`\`\`js\n${source}\n\`\`\``;
  const messages = [
    { role: 'system', content: system },
    { role: 'user', content: cacheFile ? [{ type: 'text', text, cache_control: { type: 'ephemeral' } }] : text },
  ];
  let cost = 0, tokens = 0, explanation = null, turns = 0;
  while (turns < maxTurns && explanation === null) {
    const { message, usage } = await step(messages);
    turns += 1; cost += usage?.cost ?? 0; tokens += usage?.total_tokens ?? 0;
    messages.push(message);
    if (!message.tool_calls?.length) {
      messages.push({ role: 'user', content: 'Use the tools to change scene.js, then call finish.' });
      continue;
    }
    for (const toolCall of message.tool_calls) {
      const name = toolCall.function.name;
      let args;
      try { args = JSON.parse(toolCall.function.arguments || '{}'); } catch { args = null; }   // 模型给的参数不是合法 JSON，告诉它
      if (args === null) { messages.push({ role: 'tool', tool_call_id: toolCall.id, content: 'error: arguments are not valid JSON' }); continue; }
      if (name === 'finish') { explanation = args.explanation ?? ''; messages.push({ role: 'tool', tool_call_id: toolCall.id, content: 'ok' }); continue; }
      const result = apply(name, args, source);
      source = result.source;
      messages.push({ role: 'tool', tool_call_id: toolCall.id, content: result.reply });
    }
  }
  return { source, explanation, finished: explanation !== null, turns, cost, tokens, messages };
}
