// M06 02-core/rng.js — 确定性随机内核（纯 ESM，双端位级一致）
// 只依赖 00-contracts/ids.js；不调用宿主随机、时间、IO 或内置加密模块。
// 依据：docs/00-需求原文.md 5.1、00-contracts/core-api.md、00-contracts/precedence.md。
import { RNG_STREAMS } from '../00-contracts/ids.js';

const MASK64 = 0xffffffffffffffffn;
const TWO_POW_53 = 9007199254740992; // 2^53，双精度尾数上限

// ---------- 纯 JS SHA-256（FIPS 180-4，Uint32 + Math.imul，跨平台位级一致） ----------
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]);
const SHA256_H0 = new Uint32Array([
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
]);

const rotr32 = (x, n) => ((x >>> n) | (x << (32 - n))) >>> 0;

/** 显式 UTF-8 编码（含代理对与非法代理替换），不依赖宿主 TextEncoder */
function utf8Bytes(str) {
  const s = String(str);
  const out = [];
  for (let i = 0; i < s.length; i++) {
    let cp = s.charCodeAt(i);
    if (cp >= 0xd800 && cp <= 0xdbff) {
      const lo = i + 1 < s.length ? s.charCodeAt(i + 1) : 0;
      if (lo >= 0xdc00 && lo <= 0xdfff) {
        cp = 0x10000 + ((cp - 0xd800) << 10) + (lo - 0xdc00);
        i += 1;
      } else {
        cp = 0xfffd;
      }
    } else if (cp >= 0xdc00 && cp <= 0xdfff) {
      cp = 0xfffd;
    }
    if (cp < 0x80) {
      out.push(cp);
    } else if (cp < 0x800) {
      out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    } else if (cp < 0x10000) {
      out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    } else {
      out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    }
  }
  return new Uint8Array(out);
}

/** SHA-256 -> 32 字节 Uint8Array */
function sha256Bytes(bytes) {
  const bitLen = bytes.length * 8;
  const total = (Math.floor((bytes.length + 9) / 64) + 1) * 64;
  const padded = new Uint8Array(total);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  // 64 位大端比特长度写入末尾 8 字节；用显式字节写入，避免 DataView 大小端差异
  const hi = Math.floor(bitLen / 4294967296);
  const lo = bitLen >>> 0;
  for (let i = 0; i < 4; i++) {
    padded[total - 8 + i] = (hi >>> (24 - 8 * i)) & 0xff;
    padded[total - 4 + i] = (lo >>> (24 - 8 * i)) & 0xff;
  }
  const H = new Uint32Array(SHA256_H0);
  const w = new Uint32Array(64);
  for (let off = 0; off < total; off += 64) {
    for (let i = 0; i < 16; i++) {
      const j = off + i * 4;
      w[i] = ((padded[j] << 24) | (padded[j + 1] << 16) | (padded[j + 2] << 8) | padded[j + 3]) >>> 0;
    }
    for (let i = 16; i < 64; i++) {
      const x = w[i - 15];
      const y = w[i - 2];
      const s0 = (rotr32(x, 7) ^ rotr32(x, 18) ^ (x >>> 3)) >>> 0;
      const s1 = (rotr32(y, 17) ^ rotr32(y, 19) ^ (y >>> 10)) >>> 0;
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = H[0], b = H[1], c = H[2], d = H[3];
    let e = H[4], f = H[5], g = H[6], h = H[7];
    for (let i = 0; i < 64; i++) {
      const S1 = (rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25)) >>> 0;
      const ch = ((e & f) ^ (~e & g)) >>> 0;
      const t1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = (rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22)) >>> 0;
      const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 8; i++) {
    out[i * 4] = (H[i] >>> 24) & 0xff;
    out[i * 4 + 1] = (H[i] >>> 16) & 0xff;
    out[i * 4 + 2] = (H[i] >>> 8) & 0xff;
    out[i * 4 + 3] = H[i] & 0xff;
  }
  return out;
}

function sha256Hex(str) {
  const bytes = sha256Bytes(utf8Bytes(str));
  let hex = '';
  for (let i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, '0');
  return hex;
}

/**
 * 种子派生：5.1 seed(stream) = SHA256(masterSeed + ":" + battleId + ":" + stream)[0:8]
 * 取前 8 字节（16 位小写十六进制），11 条流由完整 stream 名参与哈希而完全隔离。
 */
export function deriveSeed(masterSeed, battleId, stream) {
  if (masterSeed === undefined || masterSeed === null) throw new Error('deriveSeed: masterSeed 必填');
  if (battleId === undefined || battleId === null) throw new Error('deriveSeed: battleId 必填');
  if (typeof stream !== 'string' || stream.length === 0) throw new Error('deriveSeed: stream 必填');
  return sha256Hex(`${String(masterSeed)}:${String(battleId)}:${stream}`).slice(0, 16);
}

// ---------- xoshiro256** 1.0（Blackman & Vigna，64 位 BigInt 旋转） ----------
// Golden vector（官方算法，初始状态 s = [1, 2, 3, 4]，十进制 uint64）：
//   next() #1 = 11520                (0x0000000000002d00)
//   next() #2 = 0                    (0x0000000000000000)
//   next() #3 = 1509978240           (0x000000005a007080)
//   next() #4 = 1215971899390074240  (0x10e0000000009d80)
// 另：xoshiro256ss('0123456789abcdef') 由 SHA256('0123456789abcdef') 填 4×64 位状态：
//   next() #1 = 4332463619869536053  (0x3c2000b538a06f35)
//   next() #2 = 7345864173940084501  (0x65f1c08bcff78f15)
//   next() #3 = 6471299408913256870  (0x59ceac86a77851a6)
//   next() #4 = 954332869169372559   (0x0d3e78b03051dd8f)
// 权威参考算法 xoshiro256** 1.0 的状态转移：rotl(s1*5,7)*9；t=s1<<17；
// s2^=s0,s3^=s1,s1^=s2,s0^=s3,s2^=t,s3=rotl(s3,45)。状态由种子 SHA256 均匀填充。
// 自测脚本应对照 Node 内置 SHA-256 与上述 golden vector 校验（本文件不引入任何宿主加密模块）。
const rotl64 = (x, k) => ((x << BigInt(k)) | (x >> BigInt(64 - k))) & MASK64;

function be64(bytes, off) {
  let v = 0n;
  for (let i = 0; i < 8; i++) v = (v << 8n) | BigInt(bytes[off + i]);
  return v & MASK64;
}

function xoshiroFromState(s0, s1, s2, s3) {
  if (((s0 | s1 | s2 | s3) & MASK64) === 0n) {
    throw new Error('xoshiro256**: 状态不可全零');
  }
  function next() {
    const result = (rotl64((s1 * 5n) & MASK64, 7) * 9n) & MASK64;
    const t = (s1 << 17n) & MASK64;
    s2 ^= s0; s3 ^= s1; s1 ^= s2; s0 ^= s3; s2 ^= t;
    s3 = rotl64(s3, 45);
    return result;
  }
  /** 取高 53 位转 double，[0,1) 精确均匀且双端位级一致 */
  function nextUnit() {
    return Number(next() >> 11n) / TWO_POW_53;
  }
  function nextFloat(min = 0, max = 1) {
    return min + nextUnit() * (max - min);
  }
  function roll(threshold) {
    const value = nextUnit();
    return { roll: value, threshold, hit: value <= threshold };
  }
  return { next, nextUnit, nextFloat, roll };
}

/**
 * 由 hex16 种子构造 256 位状态：SHA256(seedHex) -> 4×64 位大端字。
 * 不依赖对象键序/宿主随机；大小写 hex 归一化为小写。
 */
export function xoshiro256ss(seedHex) {
  if (typeof seedHex !== 'string' || !/^[0-9a-fA-F]{16}$/.test(seedHex)) {
    throw new Error('xoshiro256ss: seedHex 须为 16 位十六进制字符串');
  }
  const digest = sha256Bytes(utf8Bytes(seedHex.toLowerCase()));
  let s0 = be64(digest, 0), s1 = be64(digest, 8), s2 = be64(digest, 16), s3 = be64(digest, 24);
  if (((s0 | s1 | s2 | s3) & MASK64) === 0n) {
    const alt = sha256Bytes(utf8Bytes(`${seedHex.toLowerCase()}:xoshiro`));
    s0 = be64(alt, 0); s1 = be64(alt, 8); s2 = be64(alt, 16); s3 = be64(alt, 24);
  }
  return xoshiroFromState(s0, s1, s2, s3);
}

/** 11 条独立流管理器；掷骰记录写入 log，drainLogs 返回并清空 */
export function createRngManager({ masterSeed, battleId } = {}) {
  if (masterSeed === undefined || masterSeed === null) throw new Error('createRngManager: masterSeed 必填');
  if (battleId === undefined || battleId === null) throw new Error('createRngManager: battleId 必填');
  const streams = new Map();
  for (const name of RNG_STREAMS) {
    streams.set(name, xoshiro256ss(deriveSeed(masterSeed, battleId, name)));
  }
  const log = [];
  let rollSeq = 0;
  let currentStream = null;

  function stream(name) {
    if (!RNG_STREAMS.includes(name)) throw new Error(`未登记的 RNG 流: ${String(name)}`);
    currentStream = name;
    return streams.get(name);
  }

  /** hit 规则 roll <= threshold（必中传 threshold = 1）；meta 不覆盖规范字段 */
  function roll(name, threshold, meta = {}) {
    if (typeof threshold !== 'number' || !Number.isFinite(threshold)) {
      throw new Error(`非法 threshold: ${String(threshold)}`);
    }
    const value = stream(name).nextUnit();
    const hit = value <= threshold;
    rollSeq += 1;
    const m = meta && typeof meta === 'object' ? meta : {};
    const record = {
      ...m,
      rollId: `R${String(rollSeq).padStart(6, '0')}`,
      battleId: String(battleId),
      stream: name,
      threshold,
      roll: value,
      hit,
      operator: '<=',
      outcome: hit ? 'HIT' : 'MISS',
      round: m.round ?? null,
      actionSeq: m.actionSeq ?? null,
      phase: m.phase ?? null,
      actorId: m.actorId ?? null,
      targetId: m.targetId ?? null,
      skillKey: m.skillKey ?? null,
      tag: m.tag ?? null
    };
    log.push(record);
    return record;
  }

  function drainLogs() {
    return log.splice(0, log.length);
  }

  function getCurrentStream() {
    return currentStream;
  }

  return { stream, roll, drainLogs, log, getCurrentStream };
}
