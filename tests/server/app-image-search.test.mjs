import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../../server/app.mjs';
import {
  NO_BUILD_DIR,
  disposeApp,
  fetchSequence,
  jsonResponse,
  silentLogger,
  testConfig,
} from './helpers.mjs';

const VALID_KEY = `sk-${'i'.repeat(24)}`;
const AUTH = `Bearer ${VALID_KEY}`;
const BASE64_SAMPLE = Buffer.from('query-image-bytes').toString('base64');

function createIntegrationApp(fetchImpl, config = testConfig()) {
  return createApp({
    config,
    fetchImpl,
    sleep: async () => {},
    random: () => 0,
    logger: silentLogger(),
    staticDir: NO_BUILD_DIR,
  });
}

const auth = (req) => req.set('Authorization', AUTH);

const upstreamImageResult = {
  title: 'DeepSeek V4 海报',
  url: 'https://example.com/posters/deepseek-v4',
  snippet: '短摘要',
  summary: '长摘要',
  content: [
    { type: 'text', text: '正文' },
    { type: 'image', img_url: 'https://img.example.com/content.png', img_alt: '正文图' },
  ],
  image: {
    originurl: 'https://img.example.com/origin.png',
    image_alt: 'DeepSeek V4 发布海报',
    url: 'https://img.example.com/temp.png',
    thumbnail_url: 'https://img.example.com/thumb.png',
  },
  site_name: 'Example News',
  site_icon: 'https://example.com/favicon.ico',
  date: '2026-06-01T08:00:00+08:00',
  authority: 2,
  rerank_score: 2.1,
};

describe('POST /api/image-search 成功路径', () => {
  it('text_to_image：返回映射后的图片结果与 type', async () => {
    const fetchImpl = fetchSequence([
      jsonResponse({ type: 'text_to_image', results: [upstreamImageResult] }),
    ]);
    const app = createIntegrationApp(fetchImpl);
    try {
      const response = await auth(request(app).post('/api/image-search')).send({
        type: 'text_to_image',
        query: 'DeepSeek V4 发布海报',
        count: 5,
      });

      expect(response.status).toBe(200);
      expect(response.body.type).toBe('text_to_image');
      expect(response.body.results).toHaveLength(1);
      expect(response.body.results[0]).toMatchObject({
        title: 'DeepSeek V4 海报',
        url: 'https://example.com/posters/deepseek-v4',
        image: {
          originUrl: 'https://img.example.com/origin.png',
          imageAlt: 'DeepSeek V4 发布海报',
          url: 'https://img.example.com/temp.png',
          thumbnailUrl: 'https://img.example.com/thumb.png',
        },
        content: [
          { type: 'text', text: '正文' },
          { type: 'image', imageUrl: 'https://img.example.com/content.png', imageAlt: '正文图' },
        ],
        siteName: 'Example News',
        authority: 2,
        rerankScore: 2.1,
      });
      expect(response.body.meta).toMatchObject({ query: 'DeepSeek V4 发布海报', count: 1 });
      expect(response.headers['cache-control']).toBe('no-store');

      expect(fetchImpl.calls).toHaveLength(1);
      expect(fetchImpl.calls[0].url).toBe('https://api.deepseek.com/v1/tools/search');
      expect(JSON.parse(fetchImpl.calls[0].options.body)).toEqual({
        type: 'text_to_image',
        count: 5,
        need_content: false,
        query: 'DeepSeek V4 发布海报',
      });
    } finally {
      disposeApp(app);
    }
  });

  it('image_to_image：url、region 与可选 query 正确转发，meta.query 为空串', async () => {
    const fetchImpl = fetchSequence([
      jsonResponse({ type: 'image_to_image', results: [upstreamImageResult] }),
    ]);
    const app = createIntegrationApp(fetchImpl);
    try {
      const response = await auth(request(app).post('/api/image-search')).send({
        type: 'image_to_image',
        image: { url: 'https://example.com/query.png' },
        count: 10,
      });
      expect(response.status).toBe(200);
      expect(response.body.type).toBe('image_to_image');
      expect(response.body.meta.query).toBe('');
      expect(JSON.parse(fetchImpl.calls[0].options.body)).toEqual({
        type: 'image_to_image',
        count: 10,
        need_content: false,
        image: { url: 'https://example.com/query.png' },
      });
    } finally {
      disposeApp(app);
    }
  });

  it('image_to_image：base64 + region + query 映射为上游 snake_case', async () => {
    const fetchImpl = fetchSequence([
      jsonResponse({ type: 'image_to_image', results: [] }),
    ]);
    const app = createIntegrationApp(fetchImpl);
    try {
      const response = await auth(request(app).post('/api/image-search')).send({
        type: 'image_to_image',
        query: '同风格海报',
        image: {
          base64: BASE64_SAMPLE,
          region: { xMin: 0.1, yMin: 0.2, xMax: 0.9, yMax: 0.8 },
        },
        count: 3,
      });
      expect(response.status).toBe(200);
      expect(response.body.results).toEqual([]);
      expect(response.body.meta).toMatchObject({ query: '同风格海报', count: 0 });
      expect(JSON.parse(fetchImpl.calls[0].options.body)).toEqual({
        type: 'image_to_image',
        count: 3,
        need_content: false,
        query: '同风格海报',
        image: {
          base64: BASE64_SAMPLE,
          region: { x_min: 0.1, y_min: 0.2, x_max: 0.9, y_max: 0.8 },
        },
      });
    } finally {
      disposeApp(app);
    }
  });
});

describe('POST /api/image-search 参数校验（400 invalid_request）', () => {
  it('非法请求返回 400 且不请求上游', async () => {
    const fetchImpl = fetchSequence([]);
    const app = createIntegrationApp(fetchImpl);
    try {
      const invalidBodies = [
        {},
        { type: 'text', query: 'q' },
        { type: 'text_to_image' },
        { type: 'text_to_image', query: '   ' },
        { type: 'text_to_image', query: 'q', image: { url: 'https://example.com/a.png' } },
        { type: 'text_to_image', query: 'q', count: 0 },
        { type: 'text_to_image', query: 'q', count: 51 },
        { type: 'image_to_image' },
        { type: 'image_to_image', image: {} },
        { type: 'image_to_image', image: { url: 'ftp://example.com/a.png' } },
        { type: 'image_to_image', image: { base64: 'data:image/png;base64,AAAA' } },
        { type: 'image_to_image', image: { url: 'https://example.com/a.png', base64: BASE64_SAMPLE } },
        {
          type: 'image_to_image',
          image: { url: 'https://example.com/a.png', region: { xMin: 0.6, xMax: 0.5 } },
        },
      ];
      for (const body of invalidBodies) {
        const response = await auth(request(app).post('/api/image-search')).send(body);
        expect(response.status, JSON.stringify(body)).toBe(400);
        expect(response.body.error.code, JSON.stringify(body)).toBe('invalid_request');
        expect(response.body.error.message, JSON.stringify(body)).toMatch(/[\u4e00-\u9fa5]/);
      }
      expect(fetchImpl.calls).toHaveLength(0);
    } finally {
      disposeApp(app);
    }
  });
});

describe('POST /api/image-search 鉴权、body 上限与错误映射', () => {
  it('缺少 Key → 401，且在解析大请求体之前拒绝', async () => {
    const fetchImpl = fetchSequence([]);
    const app = createIntegrationApp(
      fetchImpl,
      testConfig({ imageSearchMaxBodyBytes: 128 }),
    );
    try {
      const response = await request(app)
        .post('/api/image-search')
        .send({ type: 'text_to_image', query: 'x'.repeat(500) });
      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('missing_api_key');
      expect(fetchImpl.calls).toHaveLength(0);
    } finally {
      disposeApp(app);
    }
  });

  it('请求体超过 IMAGE_SEARCH_MAX_BODY_BYTES → 413', async () => {
    const fetchImpl = fetchSequence([]);
    const app = createIntegrationApp(
      fetchImpl,
      testConfig({ imageSearchMaxBodyBytes: 128 }),
    );
    try {
      const response = await auth(request(app).post('/api/image-search')).send({
        type: 'image_to_image',
        image: { base64: 'A'.repeat(500) },
      });
      expect(response.status).toBe(413);
      expect(response.body.error.code).toBe('invalid_request');
      expect(response.body.error.message).toContain('请求体超过大小限制');
      expect(fetchImpl.calls).toHaveLength(0);
    } finally {
      disposeApp(app);
    }
  });

  it('带合法 Key 的非法 JSON → 400 invalid_request', async () => {
    const fetchImpl = fetchSequence([]);
    const app = createIntegrationApp(fetchImpl);
    try {
      const response = await auth(request(app).post('/api/image-search'))
        .set('Content-Type', 'application/json')
        .send('{"type": "text_to_image", "query": "unterminated');
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('invalid_request');
      expect(response.body.error.message).toContain('JSON');
      expect(fetchImpl.calls).toHaveLength(0);
    } finally {
      disposeApp(app);
    }
  });

  it('与文本搜索共享 search 限流桶', async () => {
    const fetchImpl = fetchSequence([jsonResponse({ results: [] })]);
    const app = createIntegrationApp(
      fetchImpl,
      testConfig({ searchRateLimitMax: 1 }),
    );
    try {
      const first = await auth(request(app).post('/api/search')).send({ query: 'q' });
      expect(first.status).toBe(200);
      const second = await auth(request(app).post('/api/image-search')).send({
        type: 'text_to_image',
        query: '海报',
      });
      expect(second.status).toBe(429);
      expect(second.body.error.code).toBe('rate_limited');
      expect(fetchImpl.calls).toHaveLength(1);
    } finally {
      disposeApp(app);
    }
  });

  it('上游 400（如内容安全）透传 message 与 upstreamStatus', async () => {
    const fetchImpl = fetchSequence([
      jsonResponse({ error: { message: 'Content Exists Risk' } }, { status: 400 }),
    ]);
    const app = createIntegrationApp(fetchImpl);
    try {
      const response = await auth(request(app).post('/api/image-search')).send({
        type: 'image_to_image',
        image: { base64: BASE64_SAMPLE },
      });
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('invalid_request');
      expect(response.body.error.message).toBe('Content Exists Risk');
      expect(response.body.error.upstreamStatus).toBe(400);
      expect(fetchImpl.calls).toHaveLength(1);
    } finally {
      disposeApp(app);
    }
  });
});
