import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { CareerService } from '../../career/data-access/career.service';
import { AdminCareer } from './career';
import { isolateTestLanguage } from '../../../../../test-support/test-language';

describe('AdminCareer', () => {
  isolateTestLanguage('en');
  let fixture: ComponentFixture<AdminCareer>;
  let api: jasmine.SpyObj<CareerService>;

  beforeEach(async () => {
    api = jasmine.createSpyObj<CareerService>('CareerService', [
      'getSkills', 'getExperiences', 'getEducation', 'createSkill', 'updateSkill', 'deleteSkill',
      'createExperience', 'updateExperience', 'deleteExperience', 'createEducation', 'updateEducation', 'deleteEducation',
    ]);
    api.getSkills.and.returnValue(of([]));
    api.getExperiences.and.returnValue(of([]));
    api.getEducation.and.returnValue(of([]));
    api.createSkill.and.returnValue(of({ id: 1, name: 'Spring Boot', category: 'Backend', level: 'Advanced', icon: 'spring', url: 'https://spring.io' }));
    api.updateSkill.and.returnValue(of({ id: 1, name: 'Spring Boot', category: 'Backend', level: 'Expert', icon: 'spring', url: 'https://spring.io' }));
    api.deleteSkill.and.returnValue(of(void 0));
    api.createExperience.and.returnValue(of({ id: 2, position: 'Engineer', company: 'Example', location: 'Tunis', startDate: '2025-01-01', endDate: '2025-12-31', current: true, description: 'Built APIs', companyWebsite: 'https://example.com' }));
    api.updateExperience.and.returnValue(of({ id: 2, position: 'Engineer', company: 'Example', location: 'Tunis', startDate: '2025-01-01', endDate: '2025-12-31', current: true, description: 'Built APIs', companyWebsite: 'https://example.com' }));
    api.deleteExperience.and.returnValue(of(void 0));
    api.createEducation.and.returnValue(of({ id: 3, institution: 'ENIT', degree: 'Engineering', fieldOfStudy: 'Software', startDate: '2022-09-01', endDate: '2027-06-30', current: true, description: 'Studies', institutionWebsite: 'https://enit.tn' }));
    api.updateEducation.and.returnValue(of({ id: 3, institution: 'ENIT', degree: 'Engineering', fieldOfStudy: 'Software', startDate: '2022-09-01', endDate: '2027-06-30', current: true, description: 'Studies', institutionWebsite: 'https://enit.tn' }));
    api.deleteEducation.and.returnValue(of(void 0));
    await TestBed.configureTestingModule({ imports: [AdminCareer], providers: [provideRouter([]), { provide: CareerService, useValue: api }] }).compileComponents();
    fixture = TestBed.createComponent(AdminCareer);
    fixture.detectChanges();
  });

  it('loads the three admin lists and shows an empty state without fake data', () => {
    expect(api.getSkills).toHaveBeenCalled();
    expect(api.getExperiences).toHaveBeenCalled();
    expect(api.getEducation).toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('No skills yet');
  });

  it('accepts an empty Skills form and sends the complete trimmed create request', () => {
    const component = fixture.componentInstance;
    component.openCreate();
    fixture.detectChanges();
    const createButton: HTMLButtonElement = fixture.nativeElement.querySelector('.career-dialog-actions button[type="submit"]');
    expect(createButton.disabled).toBeFalse();
    createButton.click();
    fixture.detectChanges();
    expect(component.skillForm.valid).toBeTrue();
    expect(api.createSkill).toHaveBeenCalledWith({ name: '', category: '', level: '', icon: '', url: '' });
    component.openCreate();
    component.skillForm.setValue({ name: ' Spring Boot ', category: ' Backend ', level: 'Advanced', icon: 'spring', url: 'https://spring.io/projects/spring-boot' });
    expect(component.skillForm.valid).toBeTrue();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.career-dialog-actions button[type="submit"]') as HTMLButtonElement).click();
    expect(api.createSkill).toHaveBeenCalledWith({ name: 'Spring Boot', category: 'Backend', level: 'Advanced', icon: 'spring', url: 'https://spring.io/projects/spring-boot' });
    expect(component.editorOpen()).toBeFalse();
    expect(component.skills().length).toBe(1);
    expect(component.successMessage()).toContain('created');
  });

  it('sends a full PUT payload for editing a skill', () => {
    const component = fixture.componentInstance;
    component.openSkillEdit({ id: 1, name: 'Spring Boot', category: 'Backend', level: 'Advanced', icon: 'spring', url: 'https://spring.io' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.career-icon-choice-copy strong').textContent.trim()).toBe('Spring / Spring Boot');
    component.skillForm.controls.level.setValue('Expert');
    (fixture.nativeElement.querySelector('.career-dialog-actions button[type="submit"]') as HTMLButtonElement).click();
    expect(api.updateSkill).toHaveBeenCalledWith(1, { name: 'Spring Boot', category: 'Backend', level: 'Expert', icon: 'spring', url: 'https://spring.io' });
  });

  it('creates a skill from a technology selected in the icon picker', () => {
    const component = fixture.componentInstance;
    component.openCreate();
    component.skillForm.patchValue({ name: 'Angular', category: 'Frontend', level: 'Advanced', url: 'https://angular.dev' });
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.career-icon-choice') as HTMLButtonElement).click();
    fixture.detectChanges();
    const search: HTMLInputElement = fixture.nativeElement.querySelector('.picker-search input');
    search.value = 'Angular';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('[aria-label="Select Angular"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.picker-confirm') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(component.skillForm.controls.icon.value).toBe('angular');
    (fixture.nativeElement.querySelector('.career-dialog-actions button[type="submit"]') as HTMLButtonElement).click();
    expect(api.createSkill).toHaveBeenCalledWith({ name: 'Angular', category: 'Frontend', level: 'Advanced', icon: 'angular', url: 'https://angular.dev' });
  });

  it('requires valid experience dates and always sends an expected end date for current roles', () => {
    const component = fixture.componentInstance;
    component.activeTab.set('experience');
    component.openCreate();
    fixture.detectChanges();
    component.experienceForm.setValue({ position: 'Engineer', company: 'Example', location: 'Tunis', startDate: '2025-10-01', endDate: '2025-01-01', current: true, description: 'Built APIs', companyWebsite: 'https://example.com' });
    (fixture.nativeElement.querySelector('.career-dialog-actions button[type="submit"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(api.createExperience).not.toHaveBeenCalled();
    expect(component.experienceForm.valid).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('End date must be on or after');
    fixture.detectChanges();
    component.experienceForm.controls.endDate.setValue('2026-01-01');
    (fixture.nativeElement.querySelector('.career-dialog-actions button[type="submit"]') as HTMLButtonElement).click();
    expect(api.createExperience).toHaveBeenCalledWith({ position: 'Engineer', company: 'Example', location: 'Tunis', startDate: '2025-10-01', endDate: '2026-01-01', current: true, description: 'Built APIs', companyWebsite: 'https://example.com' });
  });

  it('accepts empty and partially completed Experience forms', () => {
    const component = fixture.componentInstance;
    component.activeTab.set('experience');
    component.openCreate();
    component.save();
    expect(api.createExperience).toHaveBeenCalledWith({ position: '', company: '', location: '', startDate: null, endDate: null, current: false, description: '', companyWebsite: '' });

    component.openCreate();
    component.experienceForm.controls.position.setValue('Developer');
    component.save();
    expect(api.createExperience).toHaveBeenCalledWith({ position: 'Developer', company: '', location: '', startDate: null, endDate: null, current: false, description: '', companyWebsite: '' });
  });

  it('sends all Education fields and ISO dates when creating a current program', () => {
    const component = fixture.componentInstance;
    component.activeTab.set('education');
    component.openCreate();
    fixture.detectChanges();
    component.educationForm.setValue({ institution: 'ENIT', degree: 'Engineering Degree', fieldOfStudy: 'Software Engineering', startDate: '2022-09-01', endDate: '2027-06-30', current: true, description: 'Engineering studies.', institutionWebsite: 'https://www.enit.rnu.tn' });
    expect(component.educationForm.valid).toBeTrue();
    (fixture.nativeElement.querySelector('.career-dialog-actions button[type="submit"]') as HTMLButtonElement).click();
    expect(api.createEducation).toHaveBeenCalledWith({ institution: 'ENIT', degree: 'Engineering Degree', fieldOfStudy: 'Software Engineering', startDate: '2022-09-01', endDate: '2027-06-30', current: true, description: 'Engineering studies.', institutionWebsite: 'https://www.enit.rnu.tn' });
    expect(component.education()[0].endDate).toBe('2027-06-30');
  });

  it('accepts empty and partially completed Education forms', () => {
    const component = fixture.componentInstance;
    component.activeTab.set('education');
    component.openCreate();
    component.save();
    expect(api.createEducation).toHaveBeenCalledWith({ institution: '', degree: '', fieldOfStudy: '', startDate: null, endDate: null, current: false, description: '', institutionWebsite: '' });

    component.openCreate();
    component.educationForm.controls.degree.setValue('BSc');
    component.save();
    expect(api.createEducation).toHaveBeenCalledWith({ institution: '', degree: 'BSc', fieldOfStudy: '', startDate: null, endDate: null, current: false, description: '', institutionWebsite: '' });
  });

  it('sends a complete PUT request when editing Experience and Education', () => {
    const component = fixture.componentInstance;
    component.activeTab.set('experience');
    component.openExperienceEdit({ id: 2, position: 'Engineer', company: 'Example', location: 'Tunis', startDate: '2025-01-01', endDate: '2025-12-31', current: true, description: 'Built APIs', companyWebsite: 'https://example.com' });
    fixture.detectChanges();
    component.experienceForm.controls.position.setValue('Senior Engineer');
    (fixture.nativeElement.querySelector('.career-dialog-actions button[type="submit"]') as HTMLButtonElement).click();
    expect(api.updateExperience).toHaveBeenCalledWith(2, { position: 'Senior Engineer', company: 'Example', location: 'Tunis', startDate: '2025-01-01', endDate: '2025-12-31', current: true, description: 'Built APIs', companyWebsite: 'https://example.com' });

    component.activeTab.set('education');
    component.openEducationEdit({ id: 3, institution: 'ENIT', degree: 'Engineering', fieldOfStudy: 'Software', startDate: '2022-09-01', endDate: '2027-06-30', current: true, description: 'Studies', institutionWebsite: 'https://enit.tn' });
    fixture.detectChanges();
    component.educationForm.controls.degree.setValue('Engineering Degree');
    (fixture.nativeElement.querySelector('.career-dialog-actions button[type="submit"]') as HTMLButtonElement).click();
    expect(api.updateEducation).toHaveBeenCalledWith(3, { institution: 'ENIT', degree: 'Engineering Degree', fieldOfStudy: 'Software', startDate: '2022-09-01', endDate: '2027-06-30', current: true, description: 'Studies', institutionWebsite: 'https://enit.tn' });
  });

  it('confirms deletion before calling the selected CRUD endpoint', () => {
    const component = fixture.componentInstance;
    component.skills.set([{ id: 8, name: 'Docker', category: 'DevOps', level: 'Intermediate', icon: 'docker', url: 'https://docker.com' }]);
    fixture.detectChanges();
    component.askDelete('skills', component.skills()[0]);
    fixture.detectChanges();
    expect(api.deleteSkill).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Docker');
    component.confirmDelete();
    expect(api.deleteSkill).toHaveBeenCalledWith(8);
    expect(component.skills()).toEqual([]);
  });

  it('clears notices and keeps the editor open while a save is in progress', () => {
    const component = fixture.componentInstance;
    const router = TestBed.inject(Router);
    spyOn(router, 'navigate');
    component.successMessage.set('saved');
    component.actionError.set('oops');
    component.editorOpen.set(true);
    component.selectTab('experience');
    expect(component.successMessage()).toBe('');
    expect(component.actionError()).toBe('');
    expect(component.editorOpen()).toBeFalse();
    expect(router.navigate).toHaveBeenCalled();

    component.saving.set(true);
    component.editorOpen.set(true);
    component.selectTab('education');
    expect(component.editorOpen()).toBeTrue();
    component.closeEditor();
    expect(component.editorOpen()).toBeTrue();
  });

  it('surfaces load failures for each career collection and retries the lists', () => {
    api.getSkills.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    api.getExperiences.and.returnValue(throwError(() => new HttpErrorResponse({ status: 401 })));
    api.getEducation.and.returnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    const component = fixture.componentInstance;
    component.loadAll();
    expect(component.loadError()).toContain('connection');
    api.getSkills.and.returnValue(of([]));
    api.getExperiences.and.returnValue(of([]));
    api.getEducation.and.returnValue(of([]));
    component.loadList();
    expect(component.loadError()).toBe('');
  });

  it('edits items with missing optional fields and formats helper labels', () => {
    const component = fixture.componentInstance;
    component.openSkillEdit({ id: 4, name: null as unknown as string, category: null as unknown as string, level: null as unknown as string, icon: null as unknown as string, url: null as unknown as string });
    expect(component.skillForm.getRawValue()).toEqual({ name: '', category: '', level: '', icon: '', url: '' });
    component.openExperienceEdit({ id: 5, position: null as unknown as string, company: null as unknown as string, location: null as unknown as string, startDate: null, endDate: null, current: null, description: null as unknown as string, companyWebsite: null as unknown as string });
    expect(component.experienceForm.controls.current.value).toBeFalse();
    component.openEducationEdit({ id: 6, institution: null as unknown as string, degree: null as unknown as string, fieldOfStudy: null as unknown as string, startDate: null, endDate: null, current: null, description: null as unknown as string, institutionWebsite: null as unknown as string });
    expect(component.educationForm.controls.institution.value).toBe('');
    expect(component.dateRange('2024-01-15', '2024-03-01', true)).toContain('Present');
    expect(component.dateRange(null, null, false)).toContain('—');
    expect(component.iconLabel('  angular ')).toBe('AN');
    expect(component.iconLabel(null)).toBe('✳');
    expect(component.technologyIcon(null)).toBeUndefined();
    expect(component.technologyIcon('angular')?.id).toBe('angular');
    expect(component.periodInvalid('2025-02-01', '2025-01-01')).toBeTrue();
  });

  it('rejects invalid HTTP URLs and reversed education dates', () => {
    const component = fixture.componentInstance;
    component.openCreate();
    component.skillForm.controls.url.setValue('ftp://example.test');
    component.save();
    expect(api.createSkill).not.toHaveBeenCalled();
    expect(component.validationError()).toContain('HTTP(S)');

    component.activeTab.set('experience');
    component.openCreate();
    component.experienceForm.controls.companyWebsite.setValue('not-a-url');
    component.save();
    expect(api.createExperience).not.toHaveBeenCalled();

    component.activeTab.set('education');
    component.openCreate();
    component.educationForm.controls.institutionWebsite.setValue('javascript:alert(1)');
    component.save();
    expect(api.createEducation).not.toHaveBeenCalled();
    component.educationForm.reset({ institution: 'ENIT', degree: '', fieldOfStudy: '', startDate: '2026-01-01', endDate: '2025-01-01', current: false, description: '', institutionWebsite: '' });
    component.save();
    expect(api.createEducation).not.toHaveBeenCalled();
    expect(component.validationError()).toContain('End date');
  });

  it('maps HTTP status codes when save and delete requests fail', () => {
    const component = fixture.componentInstance;
    api.createSkill.and.returnValue(throwError(() => new HttpErrorResponse({ status: 400 })));
    component.openCreate();
    component.save();
    expect(component.actionError()).toContain('invalid');

    api.updateSkill.and.returnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    component.openSkillEdit({ id: 1, name: 'Java', category: '', level: '', icon: '', url: '' });
    component.save();
    expect(component.actionError()).toContain('denied');

    api.createExperience.and.returnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    component.activeTab.set('experience');
    component.openCreate();
    component.save();
    expect(component.actionError()).toContain('no longer exists');

    api.createEducation.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    component.activeTab.set('education');
    component.openCreate();
    component.save();
    expect(component.actionError()).toContain('server could not complete');
  });

  it('ignores duplicate save and delete submissions while a request is in flight', () => {
    const component = fixture.componentInstance;
    component.saving.set(true);
    component.save();
    expect(api.createSkill).not.toHaveBeenCalled();
    component.saving.set(false);
    component.closeEditor();
    component.confirmDelete();
    expect(api.deleteSkill).not.toHaveBeenCalled();
    component.deleting.set(true);
    component.askDelete('skills', { id: 1, name: 'Java', category: '', level: '', icon: '', url: '' });
    component.cancelDelete();
    expect(component.deleteTarget()).not.toBeNull();
  });

  it('updates an existing list item instead of duplicating it', () => {
    const component = fixture.componentInstance;
    component.skills.set([{ id: 1, name: 'Java', category: 'Backend', level: 'Advanced', icon: 'java', url: '' }]);
    component.openSkillEdit({ id: 1, name: 'Java', category: 'Backend', level: 'Advanced', icon: 'java', url: '' });
    component.save();
    expect(component.skills().length).toBe(1);
    expect(component.skills()[0].level).toBe('Expert');
  });

  it('deletes experience and education after confirmation and reports delete errors', () => {
    const component = fixture.componentInstance;
    component.experiences.set([{ id: 2, position: 'Engineer', company: 'Example', location: '', startDate: null, endDate: null, current: false, description: '', companyWebsite: '' }]);
    component.education.set([{ id: 3, institution: 'ENIT', degree: '', fieldOfStudy: '', startDate: null, endDate: null, current: false, description: '', institutionWebsite: '' }]);
    component.askDelete('experience', component.experiences()[0]);
    component.confirmDelete();
    expect(api.deleteExperience).toHaveBeenCalledWith(2);
    expect(component.experiences()).toEqual([]);

    component.askDelete('education', component.education()[0]);
    component.confirmDelete();
    expect(api.deleteEducation).toHaveBeenCalledWith(3);
    expect(component.education()).toEqual([]);

    api.deleteSkill.and.returnValue(throwError(() => new HttpErrorResponse({ status: 401 })));
    component.askDelete('skills', { id: 9, name: 'Go', category: '', level: '', icon: '', url: '' });
    component.confirmDelete();
    expect(component.actionError()).toContain('session has expired');
  });

  it('closes dialogs with Escape and traps keyboard focus', () => {
    const component = fixture.componentInstance;
    component.openCreate();
    component.onEscape();
    expect(component.editorOpen()).toBeFalse();
    component.askDelete('skills', { id: 1, name: 'Java', category: '', level: '', icon: '', url: '' });
    component.onEscape();
    expect(component.deleteTarget()).toBeNull();

    const dialog = document.createElement('div');
    const first = document.createElement('button');
    const last = document.createElement('button');
    dialog.append(first, last);
    document.body.append(dialog);
    first.focus();
    const shiftTab = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
    spyOn(shiftTab, 'preventDefault');
    spyOn(last, 'focus');
    Object.defineProperty(document, 'activeElement', { configurable: true, get: () => first });
    component.trapDialogFocus(shiftTab, dialog);
    expect(shiftTab.preventDefault).toHaveBeenCalled();
    last.focus();
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    spyOn(tab, 'preventDefault');
    spyOn(first, 'focus');
    Object.defineProperty(document, 'activeElement', { configurable: true, get: () => last });
    component.trapDialogFocus(tab, dialog);
    expect(tab.preventDefault).toHaveBeenCalled();
    component.trapDialogFocus(new KeyboardEvent('keydown', { key: 'Enter' }), dialog);
    component.trapDialogFocus(new KeyboardEvent('keydown', { key: 'Tab' }), undefined);
    dialog.remove();
  });

  it('chooses and clears skill icons from the picker', fakeAsync(() => {
    const component = fixture.componentInstance;
    component.openCreate();
    fixture.detectChanges();
    component.chooseSkillIcon('mysql');
    expect(component.skillForm.controls.icon.value).toBe('mysql');
    expect(component.iconPickerOpen()).toBeFalse();
    component.iconPickerOpen.set(true);
    component.closeIconPicker();
    expect(component.iconPickerOpen()).toBeFalse();
    component.validationError.set('stale');
    component.clearValidationError();
    expect(component.validationError()).toBe('');
    tick();
  }));
});
