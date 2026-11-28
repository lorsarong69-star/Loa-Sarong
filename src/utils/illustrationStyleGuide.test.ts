import test from 'node:test';
import assert from 'node:assert/strict';
import { createStarterBookProject } from '../data/bookTemplates';
import {
  MAX_ILLUSTRATION_PROMPT_CHARS,
  STYLE_CONSISTENCY_TIPS,
  applyTemplateToScenePrompt,
  buildCharacterAnchorLine,
  buildConsistencyPromptTemplates,
} from './illustrationStyleGuide';

test('buildCharacterAnchorLine prioritizes featured characters and falls back cleanly when empty', () => {
  const starter = createStarterBookProject();
  const both = buildCharacterAnchorLine(starter.characters);
  assert.match(both, /Sokha/);
  assert.match(both, /Kratie/);

  const sokhaOnly = buildCharacterAnchorLine(starter.characters, ['char-sokha']);
  assert.match(sokhaOnly, /Sokha/);
  assert.doesNotMatch(sokhaOnly, /Kratie/);

  const fallback = buildCharacterAnchorLine([]);
  assert.match(fallback, /consistent main storybook character/i);
});

test('buildConsistencyPromptTemplates injects selected_style, clean line art, consistent features, and zero-text rules', () => {
  const starter = createStarterBookProject();
  const templates3d = buildConsistencyPromptTemplates({
    artStyleId: '3d-cartoon',
    characters: starter.characters,
    featuredCharacterIds: ['char-sokha'],
    pageLayout: 'image-top',
    sceneMood: 'Warm morning sunlight',
  });

  assert.equal(templates3d.length, 4);
  for (const tpl of templates3d) {
    assert.match(
      tpl.prompt,
      /in the style of 3D Cartoon Storybook, simple clean line art, consistent features/,
    );
    assert.match(tpl.prompt, /Sokha/);
    assert.match(tpl.prompt, /no (text|embedded title)/i);
  }

  const templatesWatercolor = buildConsistencyPromptTemplates({
    artStyleId: 'watercolor-storybook',
    characters: starter.characters,
    pageLayout: 'cover',
  });
  assert.match(
    templatesWatercolor[0].prompt,
    /in the style of Watercolor Storybook, simple clean line art, consistent features/,
  );
  assert.match(templatesWatercolor[0].prompt, /open upper sky space/i);
});

test('applyTemplateToScenePrompt replaces, appends without duplication, and enforces max length', () => {
  const clause = 'in the style of Watercolor Storybook, simple clean line art, consistent features';

  assert.equal(applyTemplateToScenePrompt('Old prompt', clause, 'replace'), clause);

  const appended = applyTemplateToScenePrompt('Sokha holding a lantern', clause, 'append');
  assert.equal(appended, `Sokha holding a lantern, ${clause}`);

  // Calling append again does not duplicate the clause
  assert.equal(applyTemplateToScenePrompt(appended, clause, 'append'), appended);

  // Enforces character limit safely
  const huge = 'x'.repeat(MAX_ILLUSTRATION_PROMPT_CHARS + 200);
  assert.equal(applyTemplateToScenePrompt('', huge, 'replace').length, MAX_ILLUSTRATION_PROMPT_CHARS);
  assert.ok(STYLE_CONSISTENCY_TIPS.length >= 4);
});
