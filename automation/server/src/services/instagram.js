import sharp from 'sharp';
import { ContentPost } from '../models/index.js';
import { getSettings } from './settings.js';
import { config } from '../config.js';

/**
 * Instagram publishing via the Instagram Graph API (Business/Creator account
 * linked to a Facebook Page). Flow: create media container → wait until
 * FINISHED → media_publish.
 *
 * Instagram only accepts public JPEG images with an aspect ratio between
 * 4:5 and 1.91:1, so every image goes through our own /media proxy which
 * converts it to a 1080×1350 JPEG.
 */

export const publicImageUrl = (post) => `${config.publicUrl}/media/post/${post._id}.jpg`;

/** Fetch a remote image and return a 1080×1350 (4:5) JPEG buffer. */
export const renderPostJpeg = async (sourceUrl) => {
  const res = await fetch(sourceUrl, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`Image download failed (${res.status})`);
  const input = Buffer.from(await res.arrayBuffer());
  return sharp(input)
    .rotate()
    .resize(1080, 1350, { fit: 'contain', background: { r: 255, g: 255, b: 255 } })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer();
};

const graph = async (settings, path, params, method = 'POST') => {
  const { graphVersion = 'v21.0', accessToken } = settings.instagram;
  const url = new URL(`https://graph.facebook.com/${graphVersion}/${path}`);
  const body = new URLSearchParams({ ...params, access_token: accessToken });
  const res =
    method === 'GET'
      ? await fetch(`${url}?${body}`, { signal: AbortSignal.timeout(20000) })
      : await fetch(url, { method, body, signal: AbortSignal.timeout(30000) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) throw new Error(json.error?.message || `Instagram API ${res.status}`);
  return json;
};

export const publishPost = async (postId) => {
  const settings = await getSettings({ fresh: true });
  const post = await ContentPost.findOneAndUpdate(
    { _id: postId, status: { $in: ['draft', 'scheduled', 'failed'] } },
    { status: 'publishing', error: '' },
    { new: true }
  );
  if (!post) throw new Error('Post not found or already publishing/published');

  try {
    if (settings.general.dryRun) {
      post.status = 'published';
      post.simulated = true;
      post.publishedAt = new Date();
      post.error = 'Dry-run: not actually posted to Instagram';
      await post.save();
      return post;
    }

    const { enabled, accessToken, igUserId } = settings.instagram;
    if (!enabled || !accessToken || !igUserId) {
      throw new Error('Instagram is not connected — add the access token and IG user id in Integrations');
    }
    if (config.publicUrl.includes('localhost') || config.publicUrl.includes('127.0.0.1')) {
      throw new Error('AUTOPILOT_PUBLIC_URL must be a public https URL so Instagram can download the image');
    }

    const container = await graph(settings, `${igUserId}/media`, {
      image_url: publicImageUrl(post),
      caption: post.caption.slice(0, 2200),
    });

    // Wait for Instagram to process the image (usually a few seconds)
    for (let i = 0; i < 10; i++) {
      const st = await graph(settings, container.id, { fields: 'status_code' }, 'GET');
      if (st.status_code === 'FINISHED') break;
      if (st.status_code === 'ERROR' || st.status_code === 'EXPIRED') throw new Error(`Instagram processing ${st.status_code}`);
      await new Promise((r) => setTimeout(r, 3000));
    }

    const published = await graph(settings, `${igUserId}/media_publish`, { creation_id: container.id });
    let permalink = '';
    try {
      permalink = (await graph(settings, published.id, { fields: 'permalink' }, 'GET')).permalink || '';
    } catch {
      /* permalink is optional */
    }

    post.status = 'published';
    post.simulated = false;
    post.igMediaId = published.id;
    post.permalink = permalink;
    post.publishedAt = new Date();
    post.error = '';
    await post.save();
    return post;
  } catch (err) {
    post.status = 'failed';
    post.error = err.message?.slice(0, 500);
    await post.save();
    throw err;
  }
};

/** Called by the scheduler every minute. */
export const publishDuePosts = async () => {
  const due = await ContentPost.find({ status: 'scheduled', scheduledAt: { $lte: new Date() } }).limit(3);
  for (const post of due) {
    try {
      await publishPost(post._id);
    } catch (err) {
      console.error('[instagram] scheduled publish failed:', err.message);
    }
  }
  return due.length;
};

export const testInstagram = async () => {
  const settings = await getSettings({ fresh: true });
  const { accessToken, igUserId } = settings.instagram;
  if (!accessToken || !igUserId) throw new Error('Add the access token and IG user id first');
  const me = await graph(settings, igUserId, { fields: 'username,followers_count,media_count' }, 'GET');
  return `Connected to @${me.username} (${me.followers_count ?? '?'} followers, ${me.media_count ?? '?'} posts)`;
};
