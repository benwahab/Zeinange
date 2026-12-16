export interface ServiceCategoryPublic {
  id: string;
  code: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  sort_order: number;
  services: ServicePublic[];
}

export interface ServicePublic {
  id: string;
  code: string;
  name: string;
  slug: string;
  summary: string | null;
  description: string | null;
  price_mode: "on_quote" | "fixed";
  price_amount: number | null;
  currency: string;
  duration_minutes: number | null;
  coverage_notes: string | null;
  requirements: string | null;
  conditions: string | null;
  requires_regulatory_approval: number;
  category_id: string;
  category_name?: string;
  category_description?: string;
}

export interface PublicConfig {
  app: string;
  environment: string;
  support: { phone: string | null; email: string | null };
  legal: {
    company_name: string | null;
    company_address: string | null;
    registration_number: string | null;
    privacy_policy_version: string | null;
    terms_version: string | null;
  };
  flags: { catalogue_published: boolean };
  notifications: { email: boolean; web_push: boolean };
  currency: string;
}

export interface LocationRegion {
  id: string;
  code: string;
  name: string;
  localities: { id: string; region_id: string; name: string; kind: string }[];
}

export interface Paged<T> {
  items: T[];
  page: number;
  pageSize: number;
  total?: number;
}

export interface BookingRow {
  id: string;
  reference: string;
  status: string;
  scheduled_start_at: string;
  scheduled_end_at: string | null;
  recurrence: string | null;
  price_amount: number | null;
  currency: string;
  service_name: string;
  client_name?: string;
  locality_name: string | null;
  agency_name: string | null;
  workers_count?: number;
}

export interface RequestRow {
  id: string;
  reference: string;
  status: string;
  source: string;
  contact_name: string;
  contact_phone: string;
  preferred_start_at: string | null;
  frequency: string | null;
  created_at: string;
  service_name: string;
  service_slug: string;
  client_name: string | null;
  beneficiary_name: string | null;
  locality_name: string | null;
  agency_name: string | null;
}

export interface NotificationRow {
  id: string;
  type: string;
  title: string;
  body: string | null;
  status: string;
  created_at: string;
  data: Record<string, unknown> | null;
}

export interface Invoice {
  id: string;
  reference: string;
  status: string;
  total: number;
  amount_paid: number;
  currency: string;
  issued_at: string | null;
  due_at: string | null;
  created_at: string;
  client_name?: string | null;
  booking_reference?: string | null;
  recurrence?: string | null;
}
