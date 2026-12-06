import { HttpErrorResponse } from '@angular/common/http';

export function profileErrorMessage(error: unknown, context: 'read' | 'save' | 'upload' | 'delete' | 'resume-upload'): string {
  if (!(error instanceof HttpErrorResponse)) {
    return context === 'read'
      ? 'Impossible de charger les informations du profil.'
      : 'Une erreur inattendue est survenue. Veuillez réessayer.';
  }

  switch (error.status) {
    case 0:
      return 'Le serveur est injoignable. Vérifiez votre connexion puis réessayez.';
    case 400:
      return context === 'save'
        ? 'Certaines informations sont invalides. Vérifiez les champs et réessayez.'
        : context === 'resume-upload'
          ? 'Le fichier PDF est invalide. Choisissez un CV PDF valide.'
          : 'La demande n’a pas pu être traitée.';
    case 401:
      return 'Votre session a expiré. Reconnectez-vous pour continuer.';
    case 403:
      return 'Vous n’avez pas les droits nécessaires pour effectuer cette action.';
    case 404:
      return context === 'delete'
        ? 'Le profil ou son image est introuvable.'
        : 'Les informations du profil sont introuvables.';
    case 413:
      return context === 'resume-upload'
        ? 'Ce CV dépasse la limite autorisée de 10 Mio.'
        : 'Cette image dépasse la limite autorisée de 5 Mio.';
    case 415:
      return context === 'resume-upload'
        ? 'Format non pris en charge. Choisissez un fichier PDF.'
        : 'Format non pris en charge. Choisissez une image JPG, PNG ou WebP.';
    case 500:
      if (context === 'resume-upload') return 'Le stockage du CV a échoué. Réessayez plus tard.';
      return context === 'upload' || context === 'delete'
        ? 'Le stockage de l’image a échoué. Réessayez plus tard.'
        : 'Le serveur n’a pas pu traiter la demande. Réessayez plus tard.';
    case 502:
    case 503:
      if (context === 'resume-upload') return 'Le stockage du CV a échoué. Réessayez plus tard.';
      return context === 'read'
        ? 'Impossible de charger les informations du profil.'
        : 'Une erreur est survenue. Veuillez réessayer.';
    default: {
      return context === 'read'
        ? 'Impossible de charger les informations du profil.'
        : 'Une erreur est survenue. Veuillez réessayer.';
    }
  }
}
