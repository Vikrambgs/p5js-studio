import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildProjectZipBlob,
  createProjectFromImportedJs,
  parseImportedProjectJson,
  serializeProjectToJson,
} from '../src/services/export/projectExport';
import { parseLinkedFilesFromHtml } from '../src/services/project/indexHtmlLinks';
import {
  createProjectFromTemplate,
  getNextSketchFileName,
} from '../src/services/project/projectTemplates';
import { resetStorageForTests } from '../src/services/storage/indexedDbStorage';
import { useProjectStore } from '../src/stores/useProjectStore';
import { useSettingsStore } from '../src/stores/useSettingsStore';

describe('IndexedDB persistence, virtual file system, and project export/import', () => {
  beforeEach(() => {
    resetStorageForTests();
    useProjectStore.setState({
      projects: [],
      activeProjectId: '',
      hydrated: false,
      saveStatus: 'idle',
      lastSavedAt: null,
      lastError: null,
    });
  });

  it('hydrates starter project with index.html, style.css, sketch0.js and persists CRUD', async () => {
    await useProjectStore.getState().hydrateProjects();
    expect(useProjectStore.getState().hydrated).toBe(true);
    const initial = useProjectStore.getState().getActiveProject()!;
    const names = initial.files.map((f) => f.name);
    expect(names).toContain('index.html');
    expect(names).toContain('style.css');
    expect(names).toContain('sketch0.js');
    // Only sketch0.js should be open as a tab by default
    expect(initial.openFileIds).toHaveLength(1);
    expect(useProjectStore.getState().getActiveFile()?.name).toBe('sketch0.js');

    const created = await useProjectStore
      .getState()
      .createProject('Orbital Sketch', 'function setup(){createCanvas(500,500);}');
    await useProjectStore.getState().renameProject(created.id, 'Orbital Sketch v2');
    const dup = await useProjectStore.getState().duplicateProject(created.id);
    expect(dup?.name).toBe('Orbital Sketch v2 (Copy)');

    // Simulate browser refresh
    useProjectStore.setState({
      projects: [],
      activeProjectId: '',
      hydrated: false,
    });
    await useProjectStore.getState().hydrateProjects();

    const restored = useProjectStore
      .getState()
      .projects.find((p) => p.id === dup?.id);
    expect(restored).toBeDefined();
    expect(
      restored?.files.find((f) => f.name === 'sketch0.js')?.content,
    ).toContain('createCanvas(500,500)');

    await useProjectStore.getState().deleteProject(dup!.id);
    expect(
      useProjectStore.getState().projects.some((p) => p.id === dup!.id),
    ).toBe(false);
  });

  it('supports folders, arbitrary file extensions, moving, linking/unlinking, and device import', async () => {
    await useProjectStore.getState().hydrateProjects();

    // Create folder and arbitrary-extension file
    const folderOk = await useProjectStore.getState().createFolder('src/utils');
    expect(folderOk).toBe(true);

    const jsonFile = await useProjectStore
      .getState()
      .addFile('data.json', '{"count": 3}');
    expect(jsonFile?.name).toBe('data.json');
    expect(jsonFile?.language).toBe('json');

    const helperJs = await useProjectStore
      .getState()
      .addFile('helper.js', 'const A = 1;');
    expect(helperJs).not.toBeNull();

    // Link helper.js in index.html -> inserted before sketch0.js so classes load first
    await useProjectStore.getState().toggleLinkInIndexHtml(helperJs!.id, true);
    let htmlFile = useProjectStore
      .getState()
      .getActiveProject()!
      .files.find((f) => f.name === 'index.html')!;
    const linkedScripts = parseLinkedFilesFromHtml(htmlFile.content).linkedScripts;
    expect(linkedScripts).toContain('helper.js');
    expect(linkedScripts.indexOf('helper.js')).toBeLessThan(
      linkedScripts.indexOf('sketch0.js'),
    );

    // Move helper.js into src/utils -> index.html reference updates automatically!
    await useProjectStore.getState().moveFile(helperJs!.id, 'src/utils');
    htmlFile = useProjectStore
      .getState()
      .getActiveProject()!
      .files.find((f) => f.name === 'index.html')!;
    expect(parseLinkedFilesFromHtml(htmlFile.content).linkedScripts).toContain(
      'src/utils/helper.js',
    );

    // Import files from device into src
    const imported = await useProjectStore
      .getState()
      .importDeviceFiles([{ name: 'shader.frag', content: 'void main(){}' }], 'src');
    expect(imported[0].name).toBe('src/shader.frag');
    expect(imported[0].language).toBe('text');

    // Closing a tab must NOT delete the file from project.files
    const beforeCloseCount = useProjectStore.getState().getActiveProject()!.files.length;
    useProjectStore.getState().closeFileTab(helperJs!.id);
    const afterCloseProj = useProjectStore.getState().getActiveProject()!;
    expect(afterCloseProj.files.length).toBe(beforeCloseCount);
    expect(afterCloseProj.openFileIds).not.toContain(helperJs!.id);
    expect(afterCloseProj.files.some((f) => f.id === helperJs!.id)).toBe(true);

    // Selecting it again reopens the tab
    useProjectStore.getState().setActiveFile(helperJs!.id);
    expect(
      useProjectStore.getState().getActiveProject()!.openFileIds,
    ).toContain(helperJs!.id);

    // Delete folder removes nested files and unlinks from index.html
    await useProjectStore.getState().deleteFolder('src');
    const afterDelete = useProjectStore.getState().getActiveProject()!;
    expect(afterDelete.files.some((f) => f.name.startsWith('src/'))).toBe(false);
    const htmlAfter = afterDelete.files.find((f) => f.name === 'index.html')!;
    expect(parseLinkedFilesFromHtml(htmlAfter.content).linkedScripts).not.toContain(
      'src/utils/helper.js',
    );
  });

  it('persists editor preferences and exports/imports JSON, JS, and ZIP bundles', async () => {
    await useSettingsStore.getState().hydrateSettings();
    useSettingsStore.getState().updateSettings({
      theme: 'light',
      fontSize: 16,
      panelSplitPercent: 60,
      minimap: true,
    });
    await new Promise((r) => setTimeout(r, 30));

    useSettingsStore.setState({ hydrated: false });
    await useSettingsStore.getState().hydrateSettings();
    expect(useSettingsStore.getState().settings.theme).toBe('light');
    expect(useSettingsStore.getState().settings.fontSize).toBe(16);

    const project = createProjectFromTemplate(
      'Noise Study',
      'function setup(){createCanvas(300,300);}',
    );
    const json = serializeProjectToJson(project);
    const importedFromJson = parseImportedProjectJson(json);
    expect(importedFromJson.name).toBe('Noise Study');
    expect(importedFromJson.files.some((f) => f.name === 'sketch0.js')).toBe(true);

    const importedFromJs = createProjectFromImportedJs(
      'wave.js',
      'function draw(){background(0);}',
    );
    expect(importedFromJs.name).toBe('wave');

    const zipBlob = await buildProjectZipBlob(project);
    expect(zipBlob.size).toBeGreaterThan(100);
    const JSZip = (await import('jszip')).default;
    const loadedZip = await JSZip.loadAsync(zipBlob);
    expect(loadedZip.file('sketch0.js')).not.toBeNull();
    expect(loadedZip.file('index.html')).not.toBeNull();
    expect(loadedZip.file('style.css')).not.toBeNull();
    expect(loadedZip.file('project.json')).not.toBeNull();

    expect(getNextSketchFileName(project.files)).toBe('sketch1.js');
  });
});
