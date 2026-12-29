// scripts/gen-audio-meta.mjs
// 扫描 public/audio/articles/*.mp3，读出每条的时长（秒）与字节数，写入 src/data/audio-meta.json。
// 播客 RSS（podcast.xml）与湖上电台 /radio/ 用这份元数据展示时长与 enclosure length。
// 用法：node scripts/gen-audio-meta.mjs（重新生成文章语音后执行一次）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const audioDir = path.join(root, 'public', 'audio', 'articles');
const outFile = path.join(root, 'src', 'data', 'audio-meta.json');

// MPEG Audio Layer III 帧头表。
const bitrateV1L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const bitrateV2L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const sampleV1 = [44100, 48000, 32000];
const sampleV2 = [22050, 24000, 16000];
const sampleV25 = [11025, 12000, 8000];

export function parseMp3(buf) {
  let pos = 0;
  if (buf.length >= 10 && buf.slice(0, 3).toString('latin1') === 'ID3') {
    const size = ((buf[6] & 0x7f) << 21) | ((buf[7] & 0x7f) << 14) | ((buf[8] & 0x7f) << 7) | (buf[9] & 0x7f);
    pos = 10 + size;
  }
  let duration = 0;
  let frames = 0;
  while (pos + 4 <= buf.length) {
    if (buf[pos] !== 0xff || (buf[pos + 1] & 0xe0) !== 0xe0) {
      pos++;
      continue;
    }
    const version = (buf[pos + 1] >> 3) & 3;
    const layer = (buf[pos + 1] >> 1) & 3;
    const bitrateIndex = (buf[pos + 2] >> 4) & 15;
    const sampleIndex = (buf[pos + 2] >> 2) & 3;
    const padding = (buf[pos + 2] >> 1) & 1;
    if (layer !== 1 || bitrateIndex === 0 || bitrateIndex === 15 || sampleIndex === 3) {
      pos++;
      continue;
    }
    let bitrate;
    let sampleRate;
    let samplesPerFrame;
    if (version === 3) {
      bitrate = bitrateV1L3[bitrateIndex] * 1000;
      sampleRate = sampleV1[sampleIndex];
      samplesPerFrame = 1152;
    } else if (version === 2) {
      bitrate = bitrateV2L3[bitrateIndex] * 1000;
      sampleRate = sampleV2[sampleIndex];
      samplesPerFrame = 576;
    } else if (version === 0) {
      bitrate = bitrateV2L3[bitrateIndex] * 1000;
      sampleRate = sampleV25[sampleIndex];
      samplesPerFrame = 576;
    } else {
      pos++;
      continue;
    }
    const frameLength = Math.floor((samplesPerFrame / 8) * bitrate / sampleRate + padding);
    if (frameLength <= 4) {
      pos++;
      continue;
    }
    frames++;
    duration += samplesPerFrame / sampleRate;
    pos += frameLength;
  }
  return { duration: Math.round(duration), frames };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!fs.existsSync(audioDir)) {
    console.error(`找不到音频目录：${audioDir}`);
    process.exit(1);
  }
  const meta = {};
  for (const file of fs.readdirSync(audioDir).filter((f) => f.endsWith('.mp3')).sort()) {
    const full = path.join(audioDir, file);
    const buf = fs.readFileSync(full);
    const { duration } = parseMp3(buf);
    const slug = file.replace(/\.mp3$/, '');
    meta[slug] = { duration, bytes: buf.length };
    console.log(`${slug}: ${duration}s, ${buf.length} bytes`);
  }
  fs.writeFileSync(outFile, JSON.stringify(meta, null, 2) + '\n', 'utf8');
  console.log(`已写入 ${path.relative(root, outFile)}（${Object.keys(meta).length} 条）`);
}
