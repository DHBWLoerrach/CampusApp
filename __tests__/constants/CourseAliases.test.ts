import {
  resolveCourseAlias,
  unresolveCourseAlias,
} from '@/constants/CourseAliases';

describe('CourseAliases', () => {
  it('handles Object.prototype property names safely in alias resolution', () => {
    expect(resolveCourseAlias('constructor')).toBe('constructor');
    expect(resolveCourseAlias('toString')).toBe('tostring');
    expect(unresolveCourseAlias('constructor')).toBe('constructor');
    expect(unresolveCourseAlias('valueOf')).toBe('valueof');
  });
});
