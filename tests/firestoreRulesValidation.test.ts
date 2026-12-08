import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { AnalyzeIssueRequestSchema } from '../server/validators/issueSchemas.ts';

describe('Firestore Blueprint & Security Rules Alignment', () => {
  it('verifies firebase-blueprint.json and firestore.rules define all 5 collections and strict size guards', () => {
    const blueprintRaw = fs.readFileSync(
      path.resolve(process.cwd(), 'firebase-blueprint.json'),
      'utf-8'
    );
    const blueprint = JSON.parse(blueprintRaw);

    expect(Object.keys(blueprint.firestore)).toEqual([
      '/issues/{issueId}',
      '/departments/{departmentId}',
      '/issueHistory/{historyId}',
      '/notifications/{notificationId}',
      '/system/{docId}',
    ]);

    const rules = fs.readFileSync(
      path.resolve(process.cwd(), 'firestore.rules'),
      'utf-8'
    );

    expect(rules).toContain("rules_version = '2';");
    expect(rules).toContain('allow read, write: if false;');
    expect(rules).toContain('match /issues/{issueId}');
    expect(rules).toContain('match /departments/{departmentId}');
    expect(rules).toContain('match /issueHistory/{historyId}');
    expect(rules).toContain('match /notifications/{notificationId}');
    expect(rules).toContain('match /system/{docId}');
    expect(rules).toContain('data.description.size() <= 2500');
    expect(rules).toContain('data.title.size() <= 140');
    expect(rules).toContain('incoming().updatedAt == request.time');
    expect(rules).toContain("incoming().dataOrigin == 'sample' && incoming().createdAt <= request.time");
    expect(rules).toContain("existing().actorLabel == 'Workspace Seeder'");
    expect(rules).toContain('allow update: if false;');
  });

  it('rejects oversized descriptions and invalid IDs matching Dirty Dozen payloads', () => {
    const longDescription = AnalyzeIssueRequestSchema.safeParse({
      title: 'Valid title',
      description: 'X'.repeat(3000),
      location: 'Central Library',
      category: 'Infrastructure',
      urgency: 'Medium',
    });
    expect(longDescription.success).toBe(false);

    const invalidCategory = AnalyzeIssueRequestSchema.safeParse({
      title: 'Valid title',
      description: 'Valid description exceeding minimum length.',
      location: 'Central Library',
      category: 'Hacking',
      urgency: 'Medium',
    });
    expect(invalidCategory.success).toBe(false);
  });
});
