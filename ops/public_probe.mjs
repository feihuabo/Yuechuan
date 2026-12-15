// 公开端点巡检
// 边界：只访问公开端点，不带密钥、不读写私有数据、不产出内部文档。
// 用法：node public_probe.mjs   → 打印 JSON；Actions 里作为 artifact 上传。
const targets = [
  { name: '上证指数', code: 'sh000001', url: 'https://qt.gtimg.cn/q=sh000001' },
  { name: '深证成指', code: 'sz399001', url: 'https://qt.gtimg.cn/q=sz399001' },
  { name: '恒生指数', code: 'hkHSI', url: 'https://qt.gtimg.cn/q=hkHSI' },
  { name: 'GitHub API', url: 'https://api.github.com/rate_limit' },
];

// 腾讯行情返回 GBK，Node 默认按 UTF-8 读会把中文读成乱码；显式用 gbk 解码。
function decode(buf) {
  try {
    return new TextDecoder('gbk').decode(buf);
  } catch {
    return new TextDecoder('utf-8').decode(buf);
  }
}

// v_sh000001="1~上证指数~000001~3627.56~3632.59~3615.52~..."
// 字段：1=名称 3=最新价 4=昨收 5=今开
function parseQuote(text) {
  const m = text.match(/="([^"]*)"/);
  if (!m) return null;
  const f = m[1].split('~');
  if (f.length < 6) return null;
  return { name: f[1], last: f[3], prev_close: f[4], open: f[5] };
}

const started = new Date().toISOString();
const results = [];
for (const t of targets) {
  const t0 = Date.now();
  try {
    const r = await fetch(t.url, { signal: AbortSignal.timeout(10000) });
    const buf = new Uint8Array(await r.arrayBuffer());
    const text = decode(buf);
    results.push({
      name: t.name,
      status: r.status,
      ms: Date.now() - t0,
      bytes: buf.length,
      quote: parseQuote(text),
      head: text.slice(0, 60),
    });
  } catch (e) {
    results.push({ name: t.name, status: 'FAIL', ms: Date.now() - t0, error: String(e && e.message ? e.message : e) });
  }
}
// 整体结论：任一失败即非 ok，便于 Actions 侧一眼看出
const ok = results.every((x) => x.status === 200);
console.log(JSON.stringify({ ok, started_at: started, finished_at: new Date().toISOString(), results }, null, 2));
