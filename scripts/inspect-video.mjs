// Is an MP4 ready for scroll scrubbing? Keyframe about every 6 frames, moov before mdat (fast start), no audio track.
// Usage: node scripts/inspect-video.mjs <file.mp4 | https://…/delivered-rendition.mp4>
import { readFile } from 'node:fs/promises';

const input = process.argv[2];
if (!input) {
  console.error('Usage: node scripts/inspect-video.mjs <file.mp4 | https://…mp4>');
  process.exit(2);
}
const buf = /^https?:\/\//.test(input) ? Buffer.from(await (await fetch(input)).arrayBuffer()) : await readFile(input);

function boxes(start, end, visit) {
  for (let p = start; p + 8 <= end;) {
    let size = buf.readUInt32BE(p);
    let header = 8;
    if (size === 1) { size = Number(buf.readBigUInt64BE(p + 8)); header = 16; } else if (size === 0) size = end - p;
    if (size < header) break;
    visit(buf.toString('latin1', p + 4, p + 8), p + header, p + size);
    p += size;
  }
}
const order = [];
const tracks = [];
let track;
const containers = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl']);
function walk(start, end) {
  boxes(start, end, (type, s, e) => {
    if (type === 'trak') tracks.push(track = {});
    if (containers.has(type)) return walk(s, e);
    if (!track) return;
    if (type === 'hdlr') track.handler = buf.toString('latin1', s + 8, s + 12);
    if (type === 'mdhd') {
      const v1 = buf[s] === 1;
      track.timescale = buf.readUInt32BE(s + (v1 ? 20 : 12));
      track.units = v1 ? Number(buf.readBigUInt64BE(s + 24)) : buf.readUInt32BE(s + 16);
    }
    if (type === 'stsz') track.samples = buf.readUInt32BE(s + 8);
    if (type === 'stss') track.sync = Array.from({ length: buf.readUInt32BE(s + 4) }, (_, i) => buf.readUInt32BE(s + 8 + i * 4));
  });
}
boxes(0, buf.length, (type, s, e) => { order.push(type); if (type === 'moov') walk(s, e); });

const video = tracks.find(t => t.handler === 'vide');
if (!video) { console.error('No video track found.'); process.exit(1); }
const seconds = video.units / video.timescale;
const sync = video.sync || Array.from({ length: video.samples }, (_, i) => i + 1); // no stss box: every frame is a keyframe
const longestGop = Math.max(...sync.map((n, i) => (sync[i + 1] ?? video.samples + 1) - n));
const report = {
  bytes: buf.length,
  seconds: +seconds.toFixed(3),
  fps: +(video.samples / seconds).toFixed(2),
  frames: video.samples,
  keyframes: sync.length,
  longestGopFrames: longestGop,
  boxes: order.join(' > '),
  checks: { keyframeEveryFewFrames: longestGop <= 8, fastStart: order.indexOf('moov') < order.indexOf('mdat'), silent: !tracks.some(t => t.handler === 'soun') },
};
console.log(JSON.stringify(report, null, 2));
if (!Object.values(report.checks).every(Boolean)) {
  console.error('Not scrub-ready. Re-encode with: ffmpeg -i in.mp4 -an -c:v libx264 -preset slow -crf 20 -g 6 -keyint_min 6 -sc_threshold 0 -pix_fmt yuv420p -movflags +faststart out.mp4');
  process.exitCode = 1;
}
