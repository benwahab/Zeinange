export interface Env {
  DB: D1Database;
  DOCUMENTS: R2Bucket;
  ASSETS: Fetcher;

  APP_NAME: string;
  APP_ENV: string;
  PUBLIC_BASE_URL: string;
  SESSION_TTL_DAYS: string;
  ALLOWED_ORIGINS: string;
  CATALOGUE_PUBLISHED: string;
  MAX_UPLOAD_BYTES: string;

  /**
   * Binding Cloudflare Email Routing (`send_email`) pour les e-mails transactionnels.
   * Absent tant qu'aucun domaine n'est rattaché : les messages restent alors en file.
   */
  EMAIL?: {
    send(message: {
      to: string | string[];
      from: { address: string; name?: string };
      subject: string;
      text: string;
      html?: string;
    }): Promise<unknown>;
  };

  /** Secret optionnel : poivre ajouté aux mots de passe avant dérivation PBKDF2. */
  AUTH_PEPPER?: string;
  /** Secret à usage unique permettant de créer le premier compte super administrateur. */
  SETUP_TOKEN?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role_id: string;
  role_code: string;
  role_name: string;
  data_scope: "all" | "agency" | "own" | "self";
  agency_id: string | null;
  worker_kind: "employee" | "independent" | null;
  status: string;
  must_change_password: boolean;
}

export interface AuthContext {
  session_id: string;
  user: AuthUser;
  permissions: Set<string>;
}

export type AppVariables = {
  auth: AuthContext | null;
  requestId: string;
  clientIp: string;
};

export type AppEnv = { Bindings: Env; Variables: AppVariables };
