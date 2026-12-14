import { describe, it, expect, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  extractInteractionText,
  stripJsonFences,
  parseModelJson,
  pickEnum,
  clampText,
  callGeminiInteraction,
} from '../supabase/functions/_shared/gemini';
import {
  normalizeAudioMime,
  translationCacheKey,
} from '../src/lib/ai/aiAssistClient';

function walkDir(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkDir(full));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return files;
}

describe('Gemini AI Shared Helpers & Security Guarantees', () => {
  it('extractInteractionText parses steps, legacy outputs, output_text, and invalid values', () => {
    const stepsPayload = {
      steps: [
        { type: 'thought', summary: 'Inspecting photo' },
        {
          type: 'model_output',
          content: [
            { type: 'text', text: '{"category":"garbage",' },
            { type: 'text', text: '"severity":"high"}' },
          ],
        },
      ],
    };
    expect(extractInteractionText(stepsPayload)).toBe('{"category":"garbage",\n"severity":"high"}');

    const legacyOutputsPayload = {
      outputs: [{ type: 'text', text: 'legacy response' }],
    };
    expect(extractInteractionText(legacyOutputsPayload)).toBe('legacy response');

    expect(extractInteractionText({ output_text: '  sdk helper text  ' })).toBe('sdk helper text');
    expect(extractInteractionText(null)).toBe('');
    expect(extractInteractionText('garbage')).toBe('');
    expect(extractInteractionText({ steps: [{ type: 'thought' }] })).toBe('');
  });

  it('stripJsonFences, parseModelJson, pickEnum, and clampText sanitize outputs cleanly', () => {
    const fenced = '```json\n{"title":"Plastic waste","severity":"high"}\n```';
    expect(stripJsonFences(fenced)).toBe('{"title":"Plastic waste","severity":"high"}');

    const parsed = parseModelJson(fenced);
    expect(parsed).toEqual({ title: 'Plastic waste', severity: 'high' });
    expect(parseModelJson('[1,2,3]')).toBeNull();
    expect(parseModelJson('not json')).toBeNull();

    expect(pickEnum('high', ['low', 'medium', 'high'] as const, 'low')).toBe('high');
    expect(pickEnum('unknown', ['low', 'medium', 'high'] as const, 'low')).toBe('low');

    expect(clampText('<script>alert(1)</script><b>Clean</b>   text\n\t', 20)).toBe('Clean text');
    expect(clampText(undefined, 20, 'fallback')).toBe('fallback');
  });

  it('callGeminiInteraction falls back on 503, aborts on 400, and sends schema + store:false', async () => {
    const mockFetchFallback = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('busy', { status: 503 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            steps: [
              {
                type: 'model_output',
                content: [{ type: 'text', text: '{"ok":true}' }],
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    const schema = {
      type: 'object',
      properties: { ok: { type: 'boolean' } },
      required: ['ok'],
    };

    const res = await callGeminiInteraction({
      apiKey: 'test-key-not-real',
      systemInstruction: 'Return JSON',
      input: [{ type: 'text', text: 'hello' }],
      responseSchema: schema,
      fetchImpl: mockFetchFallback,
    });

    expect(res).toEqual({ ok: true, model: 'gemini-4-neon', text: '{"ok":true}' });
    expect(mockFetchFallback).toHaveBeenCalledTimes(2);

    const firstCallInit = mockFetchFallback.mock.calls[0]?.[1];
    const parsedReqBody = JSON.parse(String(firstCallInit?.body));
    expect(parsedReqBody.store).toBe(false);
    expect(parsedReqBody.response_format).toEqual({
      type: 'text',
      mime_type: 'application/json',
      schema,
    });

    const mockFetch400 = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('bad request', { status: 400 }));

    const badRes = await callGeminiInteraction({
      apiKey: 'test-key-not-real',
      systemInstruction: 'Return JSON',
      input: [{ type: 'text', text: 'hello' }],
      fetchImpl: mockFetch400,
    });
    expect(badRes).toEqual({ ok: false, status: 400 });
    expect(mockFetch400).toHaveBeenCalledTimes(1);
  });

  it('normalizes recorder audio MIME types and produces stable translation cache keys', () => {
    expect(normalizeAudioMime('audio/webm;codecs=opus')).toBe('audio/webm');
    expect(normalizeAudioMime(' AUDIO/OGG ; codecs=opus ')).toBe('audio/ogg');
    expect(translationCacheKey('ku', 'تراكم نفايات')).toBe('ku::تراكم نفايات');
    expect(translationCacheKey('ku', 'تراكم نفايات')).not.toBe(
      translationCacheKey('en', 'تراكم نفايات')
    );
  });

  it('verifies ai-assist, analyze-plant, migration RLS, and client key isolation', () => {
    const aiAssistSrc = fs.readFileSync(
      path.resolve(__dirname, '../supabase/functions/ai-assist/index.ts'),
      'utf-8'
    );
    expect(aiAssistSrc).toContain("Deno.env.get('GEMINI_API_KEY')");
    expect(aiAssistSrc).toContain('rpc_consume_ai_assist_quota');
    expect(aiAssistSrc).toContain('rpc_refund_ai_assist_quota');
    expect(aiAssistSrc).toContain('rpc_check_edge_rate_limit');
    expect(aiAssistSrc).toContain('AUTH_REQUIRED');
    expect(aiAssistSrc).toContain('untrusted_input');

    const migrationSrc = fs.readFileSync(
      path.resolve(__dirname, '../supabase/migrations/20261214000031_ai_assist_quota.sql'),
      'utf-8'
    );
    expect(migrationSrc.toUpperCase()).toContain('ENABLE ROW LEVEL SECURITY');
    expect(migrationSrc).toContain('FROM PUBLIC, anon, authenticated');

    const analyzePlantSrc = fs.readFileSync(
      path.resolve(__dirname, '../supabase/functions/analyze-plant/index.ts'),
      'utf-8'
    );
    expect(analyzePlantSrc).toContain('extractInteractionText');
    expect(analyzePlantSrc).toContain('response_format');

    const srcFiles = walkDir(path.resolve(__dirname, '../src'));
    for (const filePath of srcFiles) {
      const content = fs.readFileSync(filePath, 'utf-8');
      expect(content).not.toContain('NEXT_PUBLIC_GEMINI');
      expect(content).not.toContain('generativelanguage.googleapis.com');
    }
  });
});
