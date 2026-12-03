export interface WorkshopInstructor {
  name: string;
  role: string;
  signatureKey: 'ahmed_aziz' | 'malak_aziz' | string;
}

export interface WorkshopLayoutField {
  xPercent: number;
  yPercent: number;
  fontSizePx: number;
  color: string;
}

export interface WorkshopQrBoxLayout {
  xPercent: number;
  yPercent: number;
  sizePx: number;
}

export interface WorkshopTemplateLayout {
  participantName?: WorkshopLayoutField;
  workshopTitle?: WorkshopLayoutField;
  metaLine?: WorkshopLayoutField;
  qrBox?: WorkshopQrBoxLayout;
}

export type WorkshopTemplateMode = 'academic' | 'canva';

export interface WorkshopRecord {
  id: string;
  titleAr: string;
  descriptionAr: string;
  deliveryMode: string;
  workshopDate: string;
  durationLabel: string;
  instructors: WorkshopInstructor[];
  telegramLink?: string;
  isActive: boolean;
  templateMode: WorkshopTemplateMode;
  templateImageUrl?: string;
  templateLayout?: WorkshopTemplateLayout;
  createdAt?: string;
  updatedAt?: string;
}

export interface WorkshopCertificate {
  id: string;
  verificationCode: string;
  workshopId: string;
  userId?: string;
  participantName: string;
  workshopTitle: string;
  deliveryMode: string;
  durationLabel: string;
  instructors: WorkshopInstructor[];
  issueDate: string;
  digitalSealHash: string;
  templateMode: WorkshopTemplateMode;
  templateImageUrl?: string;
  templateLayout?: WorkshopTemplateLayout;
  isRevoked: boolean;
  revokedReason?: string;
  revokedAt?: string;
  createdAt?: string;
}

export interface WorkshopVerificationResult {
  found: boolean;
  valid: boolean;
  revoked?: boolean;
  revokedReason?: string;
  revokedAt?: string;
  participantName?: string;
  workshopTitle?: string;
  deliveryMode?: string;
  durationLabel?: string;
  instructors?: WorkshopInstructor[];
  issueDate?: string;
  verificationCode?: string;
  digitalSealHash?: string;
  templateMode?: WorkshopTemplateMode;
  templateImageUrl?: string;
  templateLayout?: WorkshopTemplateLayout;
}
