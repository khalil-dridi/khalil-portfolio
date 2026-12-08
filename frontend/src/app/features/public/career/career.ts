import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CareerResponse, Skill } from '../../career/data-access/career.models';
import { CareerService } from '../../career/data-access/career.service';
import { findTechnologyIcon, TechnologyIcon } from '../../../shared/technology-icon-picker/technology-icons';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';

interface SkillGroup { category: string; skills: Skill[]; }

@Component({
  selector: 'app-career',
  imports: [TranslatePipe],
  templateUrl: './career.html',
})
export class Career {
  private readonly api = inject(CareerService);
  private readonly destroyRef = inject(DestroyRef);
  readonly career = signal<CareerResponse>({ skills: [], experiences: [], education: [] });
  readonly loading = signal(true);
  readonly error = signal('');
  readonly skillGroups = computed<SkillGroup[]>(() => {
    const groups = new Map<string, Skill[]>();
    for (const skill of this.career().skills) {
      const category = skill.category?.trim() || 'Other';
      groups.set(category, [...(groups.get(category) ?? []), skill]);
    }
    return [...groups.entries()].map(([category, skills]) => ({ category, skills }));
  });

  constructor() { this.load(); }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.api.getCareer().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        this.career.set({ skills: response.skills ?? [], experiences: response.experiences ?? [], education: response.education ?? [] });
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Skills could not be loaded. Please try again.');
        this.loading.set(false);
      },
    });
  }

  technologyIcon(id: string | null): TechnologyIcon | undefined {
    return id ? findTechnologyIcon(id) : undefined;
  }

  externalUrl(value: string | null): string | null {
    const url = value?.trim() ?? '';
    return /^https?:\/\/[^\s]+$/.test(url) ? url : null;
  }

  iconLabel(icon: string | null): string {
    return icon?.trim().slice(0, 2).toUpperCase() || '✳';
  }
}
