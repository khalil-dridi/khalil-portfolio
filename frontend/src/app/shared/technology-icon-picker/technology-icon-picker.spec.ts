import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TechnologyIconPicker } from './technology-icon-picker';
import { isolateTestLanguage } from '../../../../test-support/test-language';

describe('TechnologyIconPicker', () => {
  isolateTestLanguage('en');
  let fixture: ComponentFixture<TechnologyIconPicker>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [TechnologyIconPicker] }).compileComponents();
    fixture = TestBed.createComponent(TechnologyIconPicker);
    fixture.detectChanges();
  });

  it('filters immediately by technology name', () => {
    const search: HTMLInputElement = fixture.nativeElement.querySelector('.picker-search input');
    search.value = 'Java';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const matches = [...fixture.nativeElement.querySelectorAll('.picker-icon-option')]
      .map((button: Element) => button.textContent.trim());
    expect(matches).toEqual(['Java', 'JavaScript']);

    search.value = 'MySQL';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.picker-icon-option').length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('MySQL');
  });

  it('searches and selects Android Studio and SonarQube with their stored identifiers', () => {
    const emitted: string[] = [];
    fixture.componentInstance.iconSelected.subscribe((value) => emitted.push(value));
    const search: HTMLInputElement = fixture.nativeElement.querySelector('.picker-search input');

    search.value = 'Android Studio';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.picker-icon-option') as HTMLButtonElement).click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.picker-confirm') as HTMLButtonElement).click();
    expect(emitted.at(-1)).toBe('androidstudio');

    search.value = 'SonarQube';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.picker-icon-option') as HTMLButtonElement).click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.picker-confirm') as HTMLButtonElement).click();
    expect(emitted.at(-1)).toBe('sonarqube');
  });

  it('filters categories and confirms the selected identifier', () => {
    const emitted: string[] = [];
    fixture.componentInstance.iconSelected.subscribe((value) => emitted.push(value));
    const frontend: HTMLButtonElement = [...fixture.nativeElement.querySelectorAll('.picker-categories button')]
      .find((button: HTMLButtonElement) => button.textContent.trim() === 'Frontend')!;
    frontend.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.picker-icon-option').length).toBe(6);

    (fixture.nativeElement.querySelector('[aria-label="Select Angular"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.picker-selected-name').textContent.trim()).toBe('Angular');
    (fixture.nativeElement.querySelector('.picker-confirm') as HTMLButtonElement).click();
    expect(emitted).toEqual(['angular']);
  });

  it('clears an existing selection', () => {
    fixture.componentRef.setInput('selectedIcon', 'mysql');
    fixture.detectChanges();
    const emitted: string[] = [];
    fixture.componentInstance.iconSelected.subscribe((value) => emitted.push(value));
    (fixture.nativeElement.querySelector('.picker-clear') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.draftId()).toBe('');
    expect(emitted).toEqual(['']);
    expect(fixture.nativeElement.textContent).toContain('No icon selected');
  });

  it('does not confirm an empty draft and closes from the backdrop or Escape', () => {
    const dismissed: void[] = [];
    const selected: string[] = [];
    const component = fixture.componentInstance;
    spyOn(component.dismiss, 'emit').and.callFake((value?: void) => dismissed.push(value));
    component.iconSelected.subscribe((value) => selected.push(value));
    component.confirm();
    expect(selected).toEqual([]);

    const backdrop: HTMLElement = fixture.nativeElement.querySelector('.technology-picker-backdrop');
    component.onBackdropClick({ target: backdrop, currentTarget: backdrop } as unknown as MouseEvent);
    expect(dismissed.length).toBe(1);
    component.onBackdropClick({ target: backdrop.firstElementChild, currentTarget: backdrop } as unknown as MouseEvent);
    expect(dismissed.length).toBe(1);

    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    spyOn(escape, 'preventDefault');
    spyOn(escape, 'stopPropagation');
    component.onDialogKeydown(escape);
    expect(escape.preventDefault).toHaveBeenCalled();
    expect(dismissed.length).toBe(2);
  });

  it('traps Tab focus inside the dialog and shows an empty search state', () => {
    const dialog: HTMLElement = fixture.nativeElement.querySelector('.technology-picker-dialog');
    const focusable = [...dialog.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled])')];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const activeElementDescriptor = Object.getOwnPropertyDescriptor(document, 'activeElement');
    Object.defineProperty(document, 'activeElement', { configurable: true, get: () => last });
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    spyOn(tab, 'preventDefault');
    spyOn(first, 'focus');
    fixture.componentInstance.onDialogKeydown(tab);
    expect(tab.preventDefault).toHaveBeenCalled();

    Object.defineProperty(document, 'activeElement', { configurable: true, get: () => first });
    const shiftTab = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
    spyOn(shiftTab, 'preventDefault');
    spyOn(last, 'focus');
    fixture.componentInstance.onDialogKeydown(shiftTab);
    expect(shiftTab.preventDefault).toHaveBeenCalled();
    if (activeElementDescriptor) Object.defineProperty(document, 'activeElement', activeElementDescriptor);
    else Reflect.deleteProperty(document, 'activeElement');

    const search: HTMLInputElement = fixture.nativeElement.querySelector('.picker-search input');
    search.value = 'zzzz-not-a-technology';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No matching technologies');
    fixture.componentInstance.onDialogKeydown(new KeyboardEvent('keydown', { key: 'Enter' }));
  });
});
