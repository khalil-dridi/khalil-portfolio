import { TECHNOLOGY_ICONS, findTechnologyIcon } from './technology-icons';

describe('technology icon catalog', () => {
  it('keeps unique identifiers and reuses the existing common technology entries', () => {
    const ids = TECHNOLOGY_ICONS.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ['react', 'nodejs', 'kotlin', 'csharp', 'azure', 'amazonwebservices']) {
      expect(ids.filter((candidate) => candidate === id).length).toBe(1);
      expect(findTechnologyIcon(id)).toBeTruthy();
    }
  });

  it('assigns all catalog entries to a category and a local SVG asset path', () => {
    for (const icon of TECHNOLOGY_ICONS) {
      expect(icon.category.trim()).withContext(icon.id).not.toBe('');
      expect(icon.assetPath).withContext(icon.id).toMatch(/^\/assets\/technology-icons\/[\w-]+\.svg$/);
    }
  });

  it('registers Android Studio and SonarQube in their intended categories', () => {
    expect(findTechnologyIcon('androidstudio')).toEqual(jasmine.objectContaining({
      name: 'Android Studio', category: 'Tools', assetPath: '/assets/technology-icons/androidstudio-original.svg',
    }));
    expect(findTechnologyIcon('sonarqube')).toEqual(jasmine.objectContaining({
      name: 'SonarQube', category: 'DevOps & Cloud', assetPath: '/assets/technology-icons/sonarqube-original.svg',
    }));
  });
});
