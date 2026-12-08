import { HttpEvent, HttpEventType, HttpResponse, HttpUploadProgressEvent } from '@angular/common/http';
import { Component, HostListener, OnDestroy, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { Project } from '../../public/projects/data-access/project.models';
import { ProjectMediaResponse, ProjectService, ProjectWriteRequest } from '../../public/projects/data-access/project.service';
import { TranslatePipe } from '../../../core/i18n/translate.pipe';

type MediaKind = 'image' | 'video';
type UploadPhase = 'uploading' | 'processing' | 'success' | 'error';
interface UploadStatus {
  phase: UploadPhase;
  fileName: string;
  fileSize: number;
  loaded: number;
  total: number | null;
  progress: number | null;
  error: string | null;
}
type ProjectForm = FormGroup<{
  title: FormControl<string>;
  description: FormControl<string>;
  technologies: FormControl<string>;
  githubUrl: FormControl<string>;
}>;

@Component({
  selector: 'app-admin-projects',
  imports: [ReactiveFormsModule, DatePipe, TranslatePipe],
  templateUrl: './projects.html',
  styleUrl: './projects.scss',
})
export class AdminProjects implements OnDestroy {
  private readonly api = inject(ProjectService);
  readonly projects = signal<Project[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly query = signal('');
  readonly editorOpen = signal(false);
  readonly editingProject = signal<Project | null>(null);
  readonly detailsProject = signal<Project | null>(null);
  readonly selectedProject = this.detailsProject;
  readonly deleteTarget = signal<Project | null>(null);
  readonly saving = signal(false);
  readonly imageFile = signal<File | null>(null);
  readonly videoFile = signal<File | null>(null);
  readonly imagePreview = signal<string | null>(null);
  readonly videoPreview = signal<string | null>(null);
  readonly retryImage = signal<File | null>(null);
  readonly retryVideo = signal<File | null>(null);
  readonly retryProject = signal<Project | null>(null);
  readonly mediaKinds: MediaKind[] = ['image', 'video'];
  readonly imageUpload = signal<UploadStatus | null>(null);
  readonly videoUpload = signal<UploadStatus | null>(null);
  readonly deletingMedia = signal<MediaKind | null>(null);
  readonly form: ProjectForm = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(180)] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(65535)] }),
    technologies: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1000)] }),
    githubUrl: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(2048), Validators.pattern(/^(https?:\/\/(www\.)?github\.com\/[^\s]+)?$/i)] }),
  });

  constructor() { this.load(); }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.deleteTarget()) this.cancelDelete();
    else if (this.detailsProject()) this.closeDetails();
    else if (this.editorOpen()) this.closeEditor();
  }

  ngOnDestroy(): void {
    this.revoke(this.imagePreview());
    this.revoke(this.videoPreview());
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.api.getAdminProjects().subscribe({
      next: (items) => {
        if (!Array.isArray(items)) {
          this.error.set('The projects response was not a list. Retry or contact support.');
          this.projects.set([]);
        } else {
          this.projects.set(items);
        }
        this.loading.set(false);
      },
      error: () => {
        this.error.set('Projects could not be loaded. Check your access and try again.');
        this.loading.set(false);
      },
    });
  }

  get filteredProjects(): Project[] {
    const query = this.query().trim().toLocaleLowerCase();
    return query
      ? this.projects().filter((project) => `${project.title} ${project.description} ${project.technologies ?? ''}`.toLocaleLowerCase().includes(query))
      : this.projects();
  }

  technologies(project: Project): string[] {
    return (project.technologies ?? '').split(',').map((value) => value.trim()).filter(Boolean);
  }

  trackProject(_index: number, project: Project): number { return project.id; }
  mediaUrl(project: Project, kind: MediaKind): string {
    return (kind === 'image' ? project.backgroundImageUrl : project.demoVideoUrl) ?? `/api/projects/${project.id}/${kind}`;
  }
  fileSize(file: File): string { return this.formatBytes(file.size); }
  displayBytes(bytes: number): string { return this.formatBytes(bytes); }
  formatBytes(bytes: number): string {
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KiB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
  }
  uploadState(kind: MediaKind): UploadStatus | null { return kind === 'image' ? this.imageUpload() : this.videoUpload(); }
  isUploading(kind: MediaKind): boolean { return this.uploadState(kind)?.phase === 'uploading' || this.uploadState(kind)?.phase === 'processing'; }
  get hasActiveUploads(): boolean { return this.isUploading('image') || this.isUploading('video'); }

  updateQuery(event: Event): void { this.query.set((event.target as HTMLInputElement).value); }

  openCreate(): void {
    if (this.hasActiveUploads) return;
    this.clearPreviews();
    this.clearUploadStates();
    this.error.set('');
    this.message.set('');
    this.editingProject.set(null);
    this.detailsProject.set(null);
    this.form.reset({ title: '', description: '', technologies: '', githubUrl: '' });
    this.editorOpen.set(true);
  }

  openEdit(project: Project): void {
    if (this.hasActiveUploads) return;
    this.error.set('');
    this.message.set('');
    this.clearPreviews();
    this.clearUploadStates();
    this.detailsProject.set(null);
    this.editingProject.set(project);
    this.form.reset({ title: project.title, description: project.description, technologies: project.technologies ?? '', githubUrl: project.githubUrl ?? '' });
    this.editorOpen.set(true);
    this.api.getAdminProject(project.id).subscribe({
      next: (fresh) => {
        if (this.editingProject()?.id === fresh.id) {
          this.editingProject.set(fresh);
          this.form.reset({ title: fresh.title, description: fresh.description, technologies: fresh.technologies ?? '', githubUrl: fresh.githubUrl ?? '' });
        }
      },
      error: () => this.error.set('Could not refresh this project. You can retry by reopening it.'),
    });
  }

  openDetails(project: Project): void {
    if (this.hasActiveUploads) return;
    this.error.set('');
    this.clearPreviews();
    this.clearUploadStates();
    this.detailsProject.set(project);
    this.editorOpen.set(false);
  }

  closeEditor(): void {
    if (this.saving() || this.hasActiveUploads) return;
    this.editorOpen.set(false);
    this.editingProject.set(null);
    this.clearPreviews();
    this.clearUploadStates();
  }

  closeDetails(): void {
    if (this.hasActiveUploads || this.deletingMedia()) return;
    this.detailsProject.set(null);
    this.clearPreviews();
    this.clearUploadStates();
  }

  save(): void {
    if (this.saving() || this.hasActiveUploads) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set('Veuillez corriger les champs obligatoires et invalides.');
      return;
    }
    const payload: ProjectWriteRequest = {
      title: this.form.controls.title.value.trim(),
      description: this.form.controls.description.value.trim(),
      technologies: this.form.controls.technologies.value.trim(),
      githubUrl: this.form.controls.githubUrl.value.trim(),
    };
    const current = this.editingProject();
    this.saving.set(true);
    this.error.set('');
    const request = current ? this.api.updateAdminProject(current.id, payload) : this.api.createAdminProject(payload);
    request.subscribe({
      next: (saved) => {
        if (current) this.projects.update((items) => items.map((item) => item.id === saved.id ? saved : item));
        else this.projects.update((items) => [saved, ...items]);
        this.saving.set(false);
        if (this.imageFile() || this.videoFile()) {
          this.editingProject.set(saved);
          this.retryProject.set(saved);
          this.message.set('Project saved. Media uploads are starting.');
          this.uploadAfterSave(saved);
        } else {
          this.editorOpen.set(false);
          this.clearPreviews();
          this.message.set(current ? 'Projet modifié avec succès.' : 'Projet créé avec succès.');
        }
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(this.friendlyError(error, 'Impossible d’enregistrer le projet.'));
      },
    });
  }

  askDelete(project: Project): void { this.deleteTarget.set(project); this.error.set(''); }
  cancelDelete(): void { this.deleteTarget.set(null); }

  confirmDelete(): void {
    const target = this.deleteTarget();
    if (!target) return;
    this.api.deleteAdminProject(target.id).subscribe({
      next: () => {
        this.projects.update((items) => items.filter((project) => project.id !== target.id));
        this.deleteTarget.set(null);
        this.message.set('Projet supprimé avec succès.');
      },
      error: (error: unknown) => this.error.set(this.friendlyError(error, 'Impossible de supprimer le projet.')),
    });
  }

  selectImage(event: Event): void { this.selectFile(event, 'image'); }
  selectVideo(event: Event): void { this.selectFile(event, 'video'); }

  removeImageSelection(input?: HTMLInputElement): void {
    this.imageFile.set(null);
    this.revoke(this.imagePreview());
    this.imagePreview.set(null);
    if (input) input.value = '';
  }

  removeVideoSelection(input?: HTMLInputElement): void {
    this.videoFile.set(null);
    this.revoke(this.videoPreview());
    this.videoPreview.set(null);
    if (input) input.value = '';
  }

  uploadSelected(kind: MediaKind): void {
    const project = this.detailsProject();
    const file = kind === 'image' ? this.imageFile() : this.videoFile();
    if (!project || !file || this.isUploading(kind)) return;
    this.retryProject.set(project);
    this.mediaUpload(project, kind, file);
  }

  retryMedia(kind: MediaKind): void {
    if (this.isUploading(kind)) return;
    const project = this.retryProject();
    const file = kind === 'image' ? this.retryImage() : this.retryVideo();
    if (project && file) this.mediaUpload(project, kind, file);
  }

  deleteMedia(kind: MediaKind): void {
    const project = this.detailsProject();
    if (!project || this.deletingMedia() || this.isUploading(kind)) return;
    this.deletingMedia.set(kind);
    const request = kind === 'image' ? this.api.deleteAdminImage(project.id) : this.api.deleteAdminVideo(project.id);
    request.subscribe({
      next: () => {
        this.updateProjectMedia(project.id, kind, null);
        this.deletingMedia.set(null);
        this.message.set(kind === 'image' ? 'Image supprimée.' : 'Vidéo supprimée.');
      },
      error: (error: unknown) => {
        this.deletingMedia.set(null);
        this.error.set(this.friendlyError(error, 'Impossible de supprimer ce média.'));
      },
    });
  }

  private uploadAfterSave(project: Project): void {
    const image = this.imageFile();
    const video = this.videoFile();
    if (image) this.mediaUpload(project, 'image', image);
    if (video) this.mediaUpload(project, 'video', video);
  }

  private mediaUpload(project: Project, kind: MediaKind, file: File): void {
    if (this.isUploading(kind)) return;
    if (kind === 'image') this.retryImage.set(file);
    else this.retryVideo.set(file);
    this.retryProject.set(project);
    this.setUploadState(kind, {
      phase: 'uploading', fileName: file.name, fileSize: file.size,
      loaded: 0, total: null, progress: null, error: null,
    });

    const request = kind === 'image' ? this.api.uploadAdminImage(project.id, file) : this.api.uploadAdminVideo(project.id, file);
    request.pipe(finalize(() => {
      if (this.isUploading(kind)) {
        const previous = this.uploadState(kind)!;
        this.setUploadState(kind, { ...previous, phase: 'error', error: 'The server closed the upload before confirming the media.' });
      }
    })).subscribe({
      next: (event) => this.handleUploadEvent(event, project, kind),
      error: (error: unknown) => {
        const previous = this.uploadState(kind);
        this.setUploadState(kind, {
          ...(previous ?? { fileName: file.name, fileSize: file.size, loaded: 0, total: null, progress: null }),
          phase: 'error', error: this.friendlyError(error, `The ${kind} upload failed. You can retry it.`),
        });
      },
    });
  }

  private handleUploadEvent(event: HttpEvent<ProjectMediaResponse>, project: Project, kind: MediaKind): void {
    if (event.type === HttpEventType.Sent) {
      this.setPhase(kind, 'uploading');
      return;
    }
    if (event.type === HttpEventType.UploadProgress) {
      const progressEvent = event as HttpUploadProgressEvent;
      const total = progressEvent.total ?? null;
      const progress = total && total > 0 ? Math.min(100, Math.round(100 * progressEvent.loaded / total)) : null;
      const previous = this.uploadState(kind);
      if (!previous) return;
      this.setUploadState(kind, {
        ...previous,
        phase: total !== null && progressEvent.loaded >= total ? 'processing' : 'uploading',
        loaded: progressEvent.loaded,
        total,
        progress,
        error: null,
      });
      return;
    }
    if (event.type === HttpEventType.Response) {
      const response = (event as HttpResponse<ProjectMediaResponse>).body;
      if (!response?.mediaUrl) {
        const previous = this.uploadState(kind);
        if (previous) this.setUploadState(kind, { ...previous, phase: 'error', error: 'The server returned no media URL. Your previous media is unchanged.' });
        return;
      }
      this.updateProjectMedia(project.id, kind, response.mediaUrl);
      const previous = this.uploadState(kind);
      if (previous) this.setUploadState(kind, { ...previous, phase: 'success', loaded: previous.total ?? previous.loaded, progress: 100, error: null });
      if (kind === 'image') {
        this.retryImage.set(null);
        this.removeImageSelection();
      } else {
        this.retryVideo.set(null);
        this.removeVideoSelection();
      }
      this.message.set(kind === 'image' ? 'Image uploaded successfully.' : 'Video uploaded successfully.');
    }
  }

  private setPhase(kind: MediaKind, phase: UploadPhase): void {
    const previous = this.uploadState(kind);
    if (previous) this.setUploadState(kind, { ...previous, phase });
  }

  private setUploadState(kind: MediaKind, status: UploadStatus | null): void {
    if (kind === 'image') this.imageUpload.set(status);
    else this.videoUpload.set(status);
  }

  private updateProjectMedia(projectId: number, kind: MediaKind, mediaUrl: string | null): void {
    const field = kind === 'image' ? 'backgroundImageUrl' : 'demoVideoUrl';
    this.projects.update((items) => items.map((item) => item.id === projectId ? { ...item, [field]: mediaUrl } : item));
    this.detailsProject.update((item) => item?.id === projectId ? { ...item, [field]: mediaUrl } : item);
    this.editingProject.update((item) => item?.id === projectId ? { ...item, [field]: mediaUrl } : item);
  }

  private selectFile(event: Event, kind: MediaKind): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file || this.isUploading(kind)) return;
    this.error.set('');
    const allowed = kind === 'image' ? ['image/jpeg', 'image/png', 'image/webp'] : ['video/mp4', 'video/webm'];
    const max = kind === 'image' ? 5 * 1024 * 1024 : 100 * 1024 * 1024;
    const label = kind === 'image' ? 'image' : 'vidéo';
    if (!file.size) { this.error.set(`Le fichier ${label} est vide.`); input.value = ''; return; }
    const extension = file.name.split('.').pop()?.toLocaleLowerCase() ?? '';
    const extensions = kind === 'image' ? ['jpg', 'jpeg', 'png', 'webp'] : ['mp4', 'webm'];
    const mimeMatchesExtension = kind === 'image'
      ? (['jpg', 'jpeg'].includes(extension) ? file.type === 'image/jpeg' : extension === 'png' ? file.type === 'image/png' : extension === 'webp' ? file.type === 'image/webp' : false)
      : (extension === 'mp4' ? file.type === 'video/mp4' : extension === 'webm' ? file.type === 'video/webm' : false);
    if (!allowed.includes(file.type) || !extensions.includes(extension) || !mimeMatchesExtension) {
      this.error.set(kind === 'image' ? 'Format invalide. Choisissez une image JPG, PNG ou WebP.' : 'Format invalide. Choisissez une vidéo MP4 ou WebM.');
      input.value = '';
      return;
    }
    if (file.size > max) { this.error.set(`La taille maximale est de ${kind === 'image' ? '5 Mio' : '100 Mio'}.`); input.value = ''; return; }
    const url = URL.createObjectURL(file);
    if (kind === 'image') { this.revoke(this.imagePreview()); this.imageFile.set(file); this.imagePreview.set(url); }
    else { this.revoke(this.videoPreview()); this.videoFile.set(file); this.videoPreview.set(url); }
    this.setUploadState(kind, null);
    input.value = '';
  }

  private clearPreviews(): void { this.removeImageSelection(); this.removeVideoSelection(); }
  private clearUploadStates(): void { this.imageUpload.set(null); this.videoUpload.set(null); }
  private revoke(url: string | null): void { if (url?.startsWith('blob:')) URL.revokeObjectURL(url); }

  private friendlyError(error: unknown, fallback: string): string {
    const status = (error as { status?: number })?.status;
    if (status === 400) return 'The file or project data is invalid. Check the format and required fields.';
    if (status === 401) return 'Your session expired. Sign in again to continue.';
    if (status === 403) return 'Access denied. Your security session may have expired; reload the page.';
    if (status === 404) return 'This project or media no longer exists. Refresh the list.';
    if (status === 413) return 'The file exceeds the allowed size.';
    if (status === 502) return 'Media storage is temporarily unavailable. Retry the upload.';
    if (status === 503) return 'Media storage is not configured on the server.';
    if (status === 415) return 'This file format is not supported.';
    if (status === 500) return 'The server could not save the change. Try again later.';
    return fallback;
  }
}
