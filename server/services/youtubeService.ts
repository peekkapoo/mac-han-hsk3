import fs from 'node:fs';
import path from 'node:path';
import { db, RESOURCES_DIR, toPlain, toPlainList } from '../db.js';

export interface PlaylistVideoInput {
  position: number;
  video_id: string;
  title: string;
  duration: string;
  hsk_level: number;
  lesson_number: number | null;
  section_type: 'phonetics' | 'listening' | 'lesson';
  part_label: string;
}

export interface PlaylistJson {
  id: string;
  title: string;
  channel: string;
  url: string;
  videos: PlaylistVideoInput[];
}

export function extractPlaylistId(urlOrId: string): string {
  const trimmed = urlOrId.trim();
  const listMatch = trimmed.match(/[?&]list=([A-Za-z0-9_-]+)/);
  if (listMatch) return listMatch[1];
  if (/^[A-Za-z0-9_-]{10,}$/.test(trimmed)) return trimmed;
  throw new Error('Link hoặc ID playlist YouTube không hợp lệ (cần tham số ?list=...)');
}

export function classifyVideoTitle(title: string): {
  hsk_level: number;
  lesson_number: number | null;
  section_type: 'phonetics' | 'listening' | 'lesson';
  part_label: string;
} {
  const lvlMatch = title.match(/HSK\s*(\d+)/i);
  const hsk_level = lvlMatch ? parseInt(lvlMatch[1], 10) : 1;
  const lower = title.toLowerCase();

  let section_type: 'phonetics' | 'listening' | 'lesson' = 'lesson';
  if (lower.includes('phát âm') || lower.includes('thanh mẫu') || lower.includes('vận mẫu')) {
    section_type = 'phonetics';
  } else if (lower.includes('luyện nghe') || lower.includes('nghe hiểu')) {
    section_type = 'listening';
  }

  const lessonMatch = title.match(/Bài\s*(\d+)/i);
  const lesson_number =
    lessonMatch && section_type === 'lesson' ? parseInt(lessonMatch[1], 10) : null;

  const parenMatches = Array.from(title.matchAll(/\(([^)]+)\)/g));
  const part_label =
    parenMatches.length > 0 ? parenMatches[parenMatches.length - 1][1].trim() : '';

  return { hsk_level, lesson_number, section_type, part_label };
}

export function upsertPlaylistData(playlist: PlaylistJson): number {
  db.prepare(`
    INSERT INTO video_playlists (id, title, channel, url, video_count, synced_at)
    VALUES (?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      channel = excluded.channel,
      url = excluded.url,
      video_count = excluded.video_count,
      synced_at = datetime('now')
  `).run(playlist.id, playlist.title, playlist.channel, playlist.url, playlist.videos.length);

  const upsertLecture = db.prepare(`
    INSERT INTO video_lectures (
      playlist_id, video_id, position, title, duration,
      hsk_level, lesson_number, section_type, part_label
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(playlist_id, video_id) DO UPDATE SET
      position = excluded.position,
      title = excluded.title,
      duration = excluded.duration,
      hsk_level = excluded.hsk_level,
      lesson_number = excluded.lesson_number,
      section_type = excluded.section_type,
      part_label = excluded.part_label
  `);

  db.exec('BEGIN');
  try {
    for (const v of playlist.videos) {
      upsertLecture.run(
        playlist.id,
        v.video_id,
        v.position,
        v.title,
        v.duration || '',
        v.hsk_level,
        v.lesson_number,
        v.section_type,
        v.part_label || ''
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return playlist.videos.length;
}

export function seedPlaylistsFromResources(): Array<{
  id: string;
  title: string;
  count: number;
}> {
  const playlistsDir = path.join(RESOURCES_DIR, 'playlists');
  if (!fs.existsSync(playlistsDir)) return [];

  const files = fs.readdirSync(playlistsDir).filter((f) => f.endsWith('.json'));
  const results: Array<{ id: string; title: string; count: number }> = [];

  for (const file of files) {
    const raw = fs.readFileSync(path.join(playlistsDir, file), 'utf-8');
    const parsed = JSON.parse(raw) as PlaylistJson;
    if (parsed?.id && Array.isArray(parsed.videos)) {
      const count = upsertPlaylistData(parsed);
      results.push({ id: parsed.id, title: parsed.title, count });
      console.log(`[PlaylistSeeder] ${parsed.title}: ${count} video`);
    }
  }

  return results;
}

function walkYoutubeTree(
  node: unknown,
  onLockup: (vid: string, title: string, dur: string) => void
) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) walkYoutubeTree(item, onLockup);
    return;
  }
  const obj = node as Record<string, unknown>;

  if (obj.lockupViewModel && typeof obj.lockupViewModel === 'object') {
    const lvm = obj.lockupViewModel as Record<string, unknown>;
    const vid = typeof lvm.contentId === 'string' ? lvm.contentId : '';
    const meta = (lvm.metadata as Record<string, unknown> | undefined)?.lockupMetadataViewModel as
      | Record<string, unknown>
      | undefined;
    const titleObj = meta?.title as Record<string, unknown> | undefined;
    const title = typeof titleObj?.content === 'string' ? titleObj.content : '';
    let dur = '';
    const findDur = (x: unknown) => {
      if (!x || typeof x !== 'object' || dur) return;
      if (Array.isArray(x)) {
        x.forEach(findDur);
        return;
      }
      const d = x as Record<string, unknown>;
      if (d.thumbnailBadgeViewModel && typeof d.thumbnailBadgeViewModel === 'object') {
        const txt = String((d.thumbnailBadgeViewModel as Record<string, unknown>).text || '');
        if (txt.includes(':')) dur = txt.trim();
      }
      Object.values(d).forEach(findDur);
    };
    findDur(lvm.contentImage);
    if (vid && title) onLockup(vid, title, dur);
  }

  if (obj.playlistVideoRenderer && typeof obj.playlistVideoRenderer === 'object') {
    const pvr = obj.playlistVideoRenderer as Record<string, unknown>;
    const vid = typeof pvr.videoId === 'string' ? pvr.videoId : '';
    const titleObj = pvr.title as Record<string, unknown> | undefined;
    const runs = Array.isArray(titleObj?.runs)
      ? (titleObj.runs as Array<{ text?: string }>)
      : [];
    const title = runs.map((r) => r.text || '').join('') || String(titleObj?.simpleText || '');
    const dur = String(
      (pvr.lengthText as Record<string, unknown> | undefined)?.simpleText || ''
    );
    if (vid && title) onLockup(vid, title, dur);
  }

  for (const val of Object.values(obj)) {
    walkYoutubeTree(val, onLockup);
  }
}

export async function syncYoutubePlaylist(urlOrId: string) {
  const playlistId = extractPlaylistId(urlOrId);
  const canonicalUrl = `https://www.youtube.com/playlist?list=${playlistId}`;

  const resp = await fetch(canonicalUrl, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      'Accept-Language': 'vi,en;q=0.9',
      Cookie: 'CONSENT=YES+1',
    },
  });

  if (!resp.ok) {
    throw new Error(`Không thể tải trang playlist YouTube (HTTP ${resp.status})`);
  }

  const html = await resp.text();
  const match = html.match(/var ytInitialData = (\{.*?\});<\/script>/);

  let playlistTitle = `Playlist ${playlistId}`;
  const channel = 'YouTube';
  const videos: PlaylistVideoInput[] = [];
  const seen = new Set<string>();

  if (match) {
    const data = JSON.parse(match[1]) as Record<string, unknown>;
    const metaTitle = (
      (data.metadata as Record<string, unknown> | undefined)?.playlistMetadataRenderer as
        | Record<string, unknown>
        | undefined
    )?.title;
    if (typeof metaTitle === 'string' && metaTitle.trim()) {
      playlistTitle = metaTitle.trim();
    }

    walkYoutubeTree(data, (vid, title, dur) => {
      if (seen.has(vid)) return;
      seen.add(vid);
      const cls = classifyVideoTitle(title);
      videos.push({
        position: videos.length + 1,
        video_id: vid,
        title,
        duration: dur,
        ...cls,
      });
    });
  }

  // Fallback to YouTube Atom RSS if ytInitialData yielded nothing
  if (videos.length === 0) {
    const rssResp = await fetch(`https://www.youtube.com/feeds/videos.xml?playlist_id=${playlistId}`);
    if (rssResp.ok) {
      const xml = await rssResp.text();
      const titleMatch = xml.match(/<title>([^<]+)<\/title>/);
      if (titleMatch) playlistTitle = titleMatch[1];
      const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;
      let em: RegExpExecArray | null;
      while ((em = entryRegex.exec(xml)) !== null) {
        const vidM = em[1].match(/<yt:videoId>([^<]+)<\/yt:videoId>/);
        const tM = em[1].match(/<title>([^<]+)<\/title>/);
        if (vidM && tM && !seen.has(vidM[1])) {
          seen.add(vidM[1]);
          const cls = classifyVideoTitle(tM[1]);
          videos.push({
            position: videos.length + 1,
            video_id: vidM[1],
            title: tM[1],
            duration: '',
            ...cls,
          });
        }
      }
    }
  }

  if (videos.length === 0) {
    throw new Error('Không trích xuất được danh sách video từ playlist YouTube này.');
  }

  const playlistsDir = path.join(RESOURCES_DIR, 'playlists');
  fs.mkdirSync(playlistsDir, { recursive: true });
  const existingMeta = toPlain<{ channel?: string }>(
    db.prepare('SELECT channel FROM video_playlists WHERE id = ?').get(playlistId)
  );

  const payload: PlaylistJson = {
    id: playlistId,
    title: playlistTitle,
    channel: existingMeta?.channel || channel,
    url: canonicalUrl,
    videos,
  };

  const outFile =
    playlistId === 'PL-zPyPe42IdOa6AEBJGuIlzy4t5VD7Hbr'
      ? path.join(playlistsDir, 'hsk3_mini88.json')
      : path.join(playlistsDir, `${playlistId}.json`);
  fs.writeFileSync(outFile, JSON.stringify(payload, null, 2), 'utf-8');

  const count = upsertPlaylistData(payload);
  return { playlistId, title: playlistTitle, videoCount: count };
}

export function getAllPlaylists() {
  return toPlainList<Record<string, unknown>>(
    db
      .prepare(`
      SELECT p.*,
             COUNT(l.id) AS total_videos,
             SUM(CASE WHEN COALESCE(pr.completed, 0) = 1 THEN 1 ELSE 0 END) AS completed_videos
      FROM video_playlists p
      LEFT JOIN video_lectures l ON l.playlist_id = p.id
      LEFT JOIN video_progress pr ON pr.video_id = l.video_id
      GROUP BY p.id
      ORDER BY p.synced_at DESC
    `)
      .all()
  );
}
