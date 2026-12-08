import { describe, expect, it, afterEach, vi } from 'vitest';
import {
  calculatePriorityDeterministic,
  detectCategoryDeterministic,
  findDuplicateCandidates,
  recommendDepartmentDeterministic,
  runDeterministicAnalysis,
} from '../server/services/decisionEngine.ts';
import {
  analyzeIssueWithAI,
  buildDeterministicAssistantAnswer,
  formatGeminiErrorReason,
} from '../server/services/geminiService.ts';

describe('Decision Engine — Priority, Routing, Categorization, and Duplicates', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('calculates Critical priority with transparent breakdown for building-wide electrical hazard', () => {
    const result = calculatePriorityDeterministic({
      urgency: 'Critical',
      affectedScope: 'Whole Building / Campus',
      category: 'Electricity',
      title: 'Main breaker sparking and power outage in Engineering Block A',
      description: 'Smoke smell and sparking observed near main breaker box causing full blackout.',
    });

    expect(result.priority).toBe('Critical');
    expect(result.priorityScore).toBeGreaterThanOrEqual(85);
    expect(result.priorityBreakdown).toHaveLength(4);
    expect(result.safetyNotice).toContain('safety hazard');
  });

  it('calculates Low priority for minor individual non-safety cleaning or other issue', () => {
    const result = calculatePriorityDeterministic({
      urgency: 'Low',
      affectedScope: 'Individual',
      category: 'Other',
      title: 'Loose locker hinge in corridor',
      description: 'One small locker hinge squeaks when opened in the east hallway.',
    });

    expect(result.priority).toBe('Low');
    expect(result.priorityScore).toBeLessThan(30);
    expect(result.safetyNotice).toBeNull();
  });

  it('detects true category when reporter selects Other or mismatched category', () => {
    const detected = detectCategoryDeterministic(
      'Eduroam Wi-Fi router down in Library',
      'Students cannot connect to internet or campus network on 2nd floor.',
      'Other'
    );
    expect(detected).toBe('Internet and Wi-Fi');
  });

  it('recommends correct campus department for AV classroom equipment vs plumbing infrastructure', () => {
    const avRec = recommendDepartmentDeterministic(
      'Classroom equipment',
      'Projector HDMI unresponsive',
      'Lecture podium projector shows no signal from laptop HDMI.',
      'Main Lecture Complex'
    );
    expect(avRec.department).toBe('IT Support');

    const hvacRec = recommendDepartmentDeterministic(
      'Infrastructure',
      'Chilled water pipe leak',
      'Water dripping from ceiling tiles in hallway.',
      'Main Lecture Complex'
    );
    expect(hvacRec.department).toBe('Infrastructure');

    const labRec = recommendDepartmentDeterministic(
      'Laboratory',
      'Fume hood airflow alarm',
      'Chemical hood pressure dropped below threshold.',
      'Science & Research Lab'
    );
    expect(labRec.department).toBe('Laboratory Management');
  });

  it('detects potential duplicate reports in same location without matching closed tickets', () => {
    const candidates = findDuplicateCandidates(
      {
        title: 'Central Library 3rd floor Wi-Fi keeps disconnecting',
        description: 'Eduroam drops every 10 minutes on the library third floor study wing.',
        location: 'Central Library',
        category: 'Internet and Wi-Fi',
      },
      [
        {
          id: 'iss_open_1',
          title: 'Eduroam Wi-Fi packet loss and disconnects in Central Library 3rd floor',
          description: 'Students in the quiet study wing lose Wi-Fi connectivity every 10 minutes.',
          location: 'Central Library',
          category: 'Internet and Wi-Fi',
          status: 'Assigned',
        },
        {
          id: 'iss_closed_2',
          title: 'Eduroam Wi-Fi disconnects in Central Library 3rd floor',
          description: 'Older closed Wi-Fi ticket from last semester.',
          location: 'Central Library',
          category: 'Internet and Wi-Fi',
          status: 'Closed',
        },
        {
          id: 'iss_unrelated_3',
          title: 'Restroom soap dispenser empty in Campus Commons',
          description: 'Need refill in ground floor restroom.',
          location: 'Campus Commons & Dining',
          category: 'Cleaning',
          status: 'Submitted',
        },
      ]
    );

    expect(candidates.length).toBe(1);
    expect(candidates[0].issueId).toBe('iss_open_1');
    expect(candidates[0].similarity).toBeGreaterThanOrEqual(0.5);
  });

  it('falls back deterministically when GEMINI_API_KEY is missing', async () => {
    vi.stubEnv('GEMINI_API_KEY', '');
    const analysis = await analyzeIssueWithAI({
      title: 'Water pipe leaking in North Residence Hall lobby',
      description: 'Steady water leak from ceiling pipe above main entrance.',
      location: 'North Residence Hall',
      category: 'Infrastructure',
      urgency: 'High',
      affectedScope: 'Entire Floor',
      existingIssues: [],
    });

    expect(analysis.analysisSource).toBe('fallback');
    expect(analysis.fallbackReason).toContain('GEMINI_API_KEY');
    expect(analysis.recommendedDepartment).toBe('Infrastructure');
    expect(analysis.priority).toBe('High');
  });

  it('answers assistant queries deterministically from real dataset snapshot', () => {
    const answer = buildDeterministicAssistantAnswer({
      question: 'Which department has the highest pending workload?',
      issues: [
        {
          id: 'i1',
          title: 'Wi-Fi outage',
          location: 'Central Library',
          category: 'Internet and Wi-Fi',
          priority: 'High',
          priorityScore: 66,
          status: 'Assigned',
          assignedDepartment: 'IT Support',
          dataOrigin: 'user',
          createdAt: '2026-12-07T10:00:00Z',
        },
        {
          id: 'i2',
          title: 'Projector down',
          location: 'Main Lecture Complex',
          category: 'Classroom equipment',
          priority: 'Medium',
          priorityScore: 45,
          status: 'Submitted',
          assignedDepartment: 'IT Support',
          dataOrigin: 'user',
          createdAt: '2026-12-07T11:00:00Z',
        },
        {
          id: 'i3',
          title: 'Pipe leak',
          location: 'Engineering Block A',
          category: 'Infrastructure',
          priority: 'High',
          priorityScore: 60,
          status: 'Resolved',
          assignedDepartment: 'Infrastructure',
          dataOrigin: 'sample',
          createdAt: '2026-12-07T08:00:00Z',
        },
      ],
    });

    expect(answer.source).toBe('fallback');
    expect(answer.answer).toContain('IT Support');
    expect(answer.answer).toContain('2 active issues');
    expect(answer.referencedIssueIds).toContain('i1');
  });

  it('runDeterministicAnalysis produces bounded summary and rationale', () => {
    const res = runDeterministicAnalysis({
      title: 'Broken laboratory centrifuge lid latch',
      description: 'A'.repeat(600),
      location: 'Science & Research Lab',
      category: 'Laboratory',
      urgency: 'High',
      affectedScope: 'Classroom / Lab',
      existingIssues: [],
    });

    expect(res.conciseSummary.length).toBeLessThanOrEqual(500);
    expect(res.priorityRationale.length).toBeLessThanOrEqual(500);
    expect(res.actionRecommendation.length).toBeLessThanOrEqual(1000);
  });

  it('uses word boundaries so common words like have, access, and label do not trigger av/ac/lab keywords', () => {
    const category = detectCategoryDeterministic(
      'Card access reader bracket is jammed',
      'Students have trouble entering because the label plate fell near the surface.',
      'Other'
    );
    expect(category).toBe('Other');

    const dept = recommendDepartmentDeterministic(
      'Classroom equipment',
      'Students have broken chair',
      'Two chairs have loose screws near the back desk.',
      'Main Lecture Complex'
    );
    expect(dept.department).toBe('Infrastructure');
  });

  it('formats Gemini HTTP and timeout errors into concise operator diagnostics', () => {
    expect(formatGeminiErrorReason(new Error('503 UNAVAILABLE: high demand'))).toContain('high demand (503)');
    expect(formatGeminiErrorReason(new Error('403 PERMISSION_DENIED: API_KEY_INVALID'))).toContain(
      'Settings > Secrets'
    );
    expect(formatGeminiErrorReason(new Error('429 RESOURCE_EXHAUSTED'))).toContain('429');
    expect(formatGeminiErrorReason(new Error('Gemini request timed out (ETIMEDOUT)'))).toContain('timed out');
  });
});
