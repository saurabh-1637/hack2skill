import { afterEach, describe, expect, it, vi } from 'vitest';

const { mockGenerateContent } = vi.hoisted(() => ({
  mockGenerateContent: vi.fn(),
}));

vi.mock('@google/genai', async () => {
  const actual = await vi.importActual<typeof import('@google/genai')>('@google/genai');
  class MockGoogleGenAI {
    public models = {
      generateContent: mockGenerateContent,
    };
  }
  return {
    ...actual,
    GoogleGenAI: MockGoogleGenAI,
  };
});

import {
  analyzeIssueWithAI,
  isGeminiConfigured,
  queryAssistantWithAI,
} from '../server/services/geminiService.ts';

describe('Gemini AI Integration — Structured Triage, Multimodal, Failover & Assistant', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    mockGenerateContent.mockReset();
  });

  it('parses structured Gemini triage output and sends multimodal image parts when attached', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-server-key-value');
    expect(isGeminiConfigured()).toBe(true);

    mockGenerateContent.mockResolvedValue({
      text: JSON.stringify({
        detectedCategory: 'Electricity',
        conciseSummary: 'Engineering Block A panel sparking near feeder breaker B2.',
        recommendedDepartment: 'Electrical Maintenance',
        departmentReason: 'Main feeder breaker fault requires certified campus electrician.',
        actionRecommendation: 'De-energize feeder panel B2 and verify thermal damage before reset.',
        safetyEscalationRequired: true,
        safetyNote: 'Electrical arc flash risk confirmed; lock out circuit immediately.',
      }),
    });

    const result = await analyzeIssueWithAI({
      title: 'Sparking feeder panel in Engineering Block A',
      description: 'Circuit breaker panel B2 emitted sparks during workshop startup.',
      location: 'Engineering Block A',
      category: 'Other',
      urgency: 'Critical',
      affectedScope: 'Entire Floor',
      existingIssues: [],
      imageAttachment: {
        fileName: 'panel.png',
        mimeType: 'image/png',
        base64Data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      },
    });

    expect(result.analysisSource).toBe('gemini');
    expect(result.detectedCategory).toBe('Electricity');
    expect(result.categoryChanged).toBe(true);
    expect(result.recommendedDepartment).toBe('Electrical Maintenance');
    expect(result.priority).toBe('Critical');
    expect(result.safetyNotice).toContain('safety hazard');

    const firstCallArgs = mockGenerateContent.mock.calls[0]?.[0];
    expect(firstCallArgs.model).toBe('gemini-4-hydrogen');
    expect(firstCallArgs.contents).toEqual(
      expect.objectContaining({
        parts: expect.arrayContaining([
          expect.objectContaining({
            inlineData: expect.objectContaining({ mimeType: 'image/png' }),
          }),
        ]),
      })
    );
  });

  it('fails over from primary model ETIMEDOUT directly to secondary gemini-3.1-flash-lite', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-server-key-value');

    mockGenerateContent
      .mockRejectedValueOnce(new Error('Gemini request timed out (ETIMEDOUT)'))
      .mockResolvedValueOnce({
        text: JSON.stringify({
          detectedCategory: 'Internet and Wi-Fi',
          conciseSummary: 'Central Library 3rd floor Eduroam access point outage.',
          recommendedDepartment: 'IT Support',
          departmentReason: 'Campus WLAN infrastructure belongs to IT Support.',
          actionRecommendation: 'Inspect switch uplink telemetry for AP-LIB-304.',
          safetyEscalationRequired: false,
        }),
      });

    const result = await analyzeIssueWithAI({
      title: 'Library 3rd floor Wi-Fi down',
      description: 'Students cannot connect to Eduroam across the 3rd floor quiet desks.',
      location: 'Central Library',
      category: 'Internet and Wi-Fi',
      urgency: 'High',
      affectedScope: 'Entire Floor',
      existingIssues: [],
    });

    expect(result.analysisSource).toBe('gemini');
    expect(mockGenerateContent).toHaveBeenCalledTimes(2);
    expect(mockGenerateContent.mock.calls[0]?.[0]?.model).toBe('gemini-4-hydrogen');
    expect(mockGenerateContent.mock.calls[1]?.[0]?.model).toBe('gemini-3.1-flash-lite');
  });

  it('falls back deterministically when Gemini returns invalid JSON or mismatched schema', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-server-key-value');
    mockGenerateContent.mockResolvedValue({
      text: '{not-valid-json',
    });

    const result = await analyzeIssueWithAI({
      title: 'Water pipe leak in North Residence Hall',
      description: 'Ceiling water pipe leaking onto the first-floor east hallway.',
      location: 'North Residence Hall',
      category: 'Infrastructure',
      urgency: 'High',
      affectedScope: 'Entire Floor',
      existingIssues: [],
    });

    expect(result.analysisSource).toBe('fallback');
    expect(result.recommendedDepartment).toBe('Infrastructure');
    expect(result.fallbackReason).toContain('Gemini unavailable');
  });

  it('grounds assistant response IDs strictly against provided workspace records', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-server-key-value');
    mockGenerateContent.mockResolvedValue({
      text: JSON.stringify({
        answer: 'IT Support currently holds 1 open network issue at Central Library.',
        highlights: ['1 open issue at Central Library'],
        referencedIssueIds: ['iss_real_1', 'iss_hallucinated_999'],
      }),
    });

    const result = await queryAssistantWithAI({
      question: 'What issues need IT Support attention right now?',
      issues: [
        {
          id: 'iss_real_1',
          title: 'Library Wi-Fi dropping',
          location: 'Central Library',
          category: 'Internet and Wi-Fi',
          priority: 'High',
          priorityScore: 66,
          status: 'Assigned',
          assignedDepartment: 'IT Support',
          dataOrigin: 'user',
          createdAt: '2026-12-07T10:00:00Z',
        },
      ],
    });

    expect(result.source).toBe('gemini');
    expect(result.referencedIssueIds).toEqual(['iss_real_1']);
  });
});
