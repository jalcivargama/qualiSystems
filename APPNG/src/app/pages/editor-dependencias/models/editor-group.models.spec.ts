import { describe, expect, it } from 'vitest';
import {
  buildEditorGroupPaletteItem,
  buildNewGroupPaletteItem,
  EDITOR_GROUP_TYPE,
  EDITOR_NEW_GROUP_MARKER,
  editorGroupId,
  isEditorGroupData,
  parseEditorGroupId,
} from './editor-group.models';

describe('editor-group.models', () => {
  it('genera ids de grupo estables', () => {
    expect(editorGroupId(12)).toBe('group-12');
    expect(parseEditorGroupId('group-12')).toBe(12);
    expect(parseEditorGroupId('comp-12')).toBeNull();
  });

  it('construye ítems de paleta de grupo con isGroup', () => {
    const item = buildEditorGroupPaletteItem({ groupId: 3, name: 'QCOLISIÓN' });
    expect(item.isGroup).toBe(true);
    expect(item.type).toBe(EDITOR_GROUP_TYPE);
    expect(item.data.groupId).toBe(3);
    expect(item.data.name).toBe('QCOLISIÓN');
    expect(item.autoSize).toBe(false);
  });

  it('marca Nuevo grupo con sentinel', () => {
    const item = buildNewGroupPaletteItem();
    expect(item.data.groupId).toBe(EDITOR_NEW_GROUP_MARKER);
    expect(isEditorGroupData(item.data)).toBe(true);
    expect(isEditorGroupData({ label: 'x' })).toBe(false);
  });
});
