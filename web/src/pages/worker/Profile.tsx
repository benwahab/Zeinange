import { useEffect, useState } from "react";
import { api, errorMessage } from "../../lib/api";
import { useApi } from "../../lib/useApi";
import { useSession } from "../../lib/session";
import { formatDate, statusLabel } from "../../lib/format";
import { ErrorPanel } from "../../components/data";
import { EmailVerificationNotice } from "../../components/EmailVerificationNotice";
import {
  Alert,
  Button,
  Card,
  Field,
  Input,
  LoadingBlock,
  PageHeader,
  Select,
  StatusPill,
  Textarea,
  useToast,
} from "../../components/ui";
import { PasswordField } from "../../components/PasswordInput";

interface WorkerProfileResponse {
  profile: {
    id: string;
    worker_kind: string;
    headline: string | null;
    bio: string | null;
    skills: string | null;
    qualifications: string | null;
    experience_years: number | null;
    service_areas: string | null;
    max_weekly_hours: number | null;
    status: string;
    full_name: string;
    email: string;
    phone: string | null;
  };
  availability: { id: string; weekday: number; start_time: string; end_time: string }[];
  absences: { id: string; start_date: string; end_date: string; reason: string | null; status: string }[];
}

const WEEKDAYS = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];

export function WorkerProfilePage() {
  const toast = useToast();
  const { me } = useSession();
  const data = useApi<WorkerProfileResponse>("/me/worker");
  const [form, setForm] = useState({
    headline: "",
    bio: "",
    skills: "",
    qualifications: "",
    experience_years: "",
    service_areas: "",
    max_weekly_hours: "",
  });
  const [saving, setSaving] = useState(false);
  const [slots, setSlots] = useState<{ weekday: number; start_time: string; end_time: string }[]>([]);
  const [absence, setAbsence] = useState({ start_date: "", end_date: "", reason: "" });
  const [password, setPassword] = useState({ current: "", next: "", confirm: "" });

  useEffect(() => {
    if (!data.data) return;
    const profile = data.data.profile;
    setForm({
      headline: profile.headline ?? "",
      bio: profile.bio ?? "",
      skills: profile.skills ?? "",
      qualifications: profile.qualifications ?? "",
      experience_years: profile.experience_years ? String(profile.experience_years) : "",
      service_areas: profile.service_areas ?? "",
      max_weekly_hours: profile.max_weekly_hours ? String(profile.max_weekly_hours) : "",
    });
    setSlots(
      data.data.availability.map((slot) => ({
        weekday: slot.weekday,
        start_time: slot.start_time,
        end_time: slot.end_time,
      })),
    );
  }, [data.data]);

  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await api.patch("/me/worker", {
        headline: form.headline || undefined,
        bio: form.bio || undefined,
        skills: form.skills || undefined,
        qualifications: form.qualifications || undefined,
        experience_years: form.experience_years ? Number(form.experience_years) : undefined,
        service_areas: form.service_areas || undefined,
        max_weekly_hours: form.max_weekly_hours ? Number(form.max_weekly_hours) : undefined,
      });
      toast.show("Profil mis à jour.");
      data.reload();
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    } finally {
      setSaving(false);
    }
  };

  const saveAvailability = async () => {
    if (!me) return;
    try {
      await api.put(`/workers/${me.user.id}/availability`, {
        slots: slots.filter((slot) => slot.start_time && slot.end_time && slot.start_time < slot.end_time),
      });
      toast.show("Disponibilités enregistrées.");
      data.reload();
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    }
  };

  const requestAbsence = async () => {
    if (!me) return;
    try {
      await api.post(`/workers/${me.user.id}/absences`, {
        start_date: absence.start_date,
        end_date: absence.end_date,
        reason: absence.reason || undefined,
      });
      toast.show("Demande d'absence transmise.");
      setAbsence({ start_date: "", end_date: "", reason: "" });
      data.reload();
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    }
  };

  const changePassword = async () => {
    if (password.next !== password.confirm) {
      toast.show("Les nouveaux mots de passe ne correspondent pas.", "error");
      return;
    }
    try {
      await api.post("/auth/password", { current_password: password.current, new_password: password.next });
      toast.show("Mot de passe mis à jour.");
      setPassword({ current: "", next: "", confirm: "" });
    } catch (caught) {
      toast.show(errorMessage(caught), "error");
    }
  };

  if (data.loading) return <LoadingBlock />;
  if (data.error) return <ErrorPanel message={data.error} />;
  if (!data.data) return <ErrorPanel message="Profil indisponible." />;

  const profile = data.data.profile;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Mon profil intervenant"
        subtitle="Compétences, qualifications, disponibilités et absences transmises à la coordination."
        actions={<StatusPill status={profile.status} />}
      />

      <EmailVerificationNotice />

      {profile.status !== "verified" ? (
        <Alert tone="warning" title="Profil non vérifié">
          La vérification des pièces et références conditionne l'affectation aux missions. Contactez votre
          responsable pour compléter votre dossier.
        </Alert>
      ) : null}

      <Card>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-teal-800">Identité</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-ink-500">Nom</dt>
            <dd className="font-medium">{profile.full_name}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">E-mail</dt>
            <dd className="font-medium">{profile.email}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-500">Statut d'emploi</dt>
            <dd className="font-medium">
              {profile.worker_kind === "employee" ? "Employé ZEINANGE" : "Indépendant partenaire"}
            </dd>
          </div>
        </dl>
      </Card>

      <Card>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-teal-800">Compétences et présentation</h2>
        <form onSubmit={saveProfile} className="mt-4 space-y-3">
          <Field label="Titre professionnel" hint="Ex. : accompagnante personnes âgées">
            <Input
              value={form.headline}
              onChange={(event) => setForm({ ...form, headline: event.target.value })}
              maxLength={160}
            />
          </Field>
          <Field label="Présentation">
            <Textarea
              value={form.bio}
              onChange={(event) => setForm({ ...form, bio: event.target.value })}
              rows={3}
              maxLength={2000}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Compétences" hint="Séparées par des virgules">
              <Input
                value={form.skills}
                onChange={(event) => setForm({ ...form, skills: event.target.value })}
                placeholder="Accompagnement, mobilité, préparation de repas"
              />
            </Field>
            <Field label="Qualifications" hint="Formations et attestations vérifiables">
              <Input
                value={form.qualifications}
                onChange={(event) => setForm({ ...form, qualifications: event.target.value })}
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Années d'expérience">
              <Input
                type="number"
                min={0}
                max={70}
                value={form.experience_years}
                onChange={(event) => setForm({ ...form, experience_years: event.target.value })}
              />
            </Field>
            <Field label="Zones d'intervention">
              <Input
                value={form.service_areas}
                onChange={(event) => setForm({ ...form, service_areas: event.target.value })}
                placeholder="Quartiers ou communes desservis"
              />
            </Field>
            <Field label="Heures hebdomadaires max.">
              <Input
                type="number"
                min={1}
                max={80}
                value={form.max_weekly_hours}
                onChange={(event) => setForm({ ...form, max_weekly_hours: event.target.value })}
              />
            </Field>
          </div>
          <Button type="submit" loading={saving}>
            Enregistrer mon profil
          </Button>
          <p className="text-xs text-ink-500">
            Les modifications de compétences et qualifications sont soumises à vérification avant prise en compte
            dans les affectations.
          </p>
        </form>
      </Card>

      <Card>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-teal-800">Disponibilités hebdomadaires</h2>
        <p className="mt-1 text-xs text-ink-500">
          Indiquez vos créneaux habituels. La coordination s'appuie sur ces plages pour proposer les missions.
        </p>
        <ul className="mt-4 space-y-2">
          {slots.map((slot, index) => (
            <li key={`${slot.weekday}-${index}`} className="flex flex-wrap items-center gap-2">
              <Select
                value={slot.weekday}
                onChange={(event) => {
                  const next = [...slots];
                  next[index] = { ...slot, weekday: Number(event.target.value) };
                  setSlots(next);
                }}
                className="max-w-40"
              >
                {WEEKDAYS.map((label, value) => (
                  <option key={label} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
              <Input
                type="time"
                value={slot.start_time}
                onChange={(event) => {
                  const next = [...slots];
                  next[index] = { ...slot, start_time: event.target.value };
                  setSlots(next);
                }}
                className="max-w-32"
              />
              <Input
                type="time"
                value={slot.end_time}
                onChange={(event) => {
                  const next = [...slots];
                  next[index] = { ...slot, end_time: event.target.value };
                  setSlots(next);
                }}
                className="max-w-32"
              />
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setSlots(slots.filter((_, position) => position !== index))}
              >
                Retirer
              </Button>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setSlots([...slots, { weekday: 1, start_time: "08:00", end_time: "12:00" }])}
          >
            Ajouter un créneau
          </Button>
          <Button size="sm" onClick={saveAvailability}>
            Enregistrer les disponibilités
          </Button>
        </div>
      </Card>

      <Card>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-teal-800">Absences</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          <Field label="Du" required>
            <Input
              type="date"
              value={absence.start_date}
              onChange={(event) => setAbsence({ ...absence, start_date: event.target.value })}
            />
          </Field>
          <Field label="Au" required>
            <Input
              type="date"
              value={absence.end_date}
              onChange={(event) => setAbsence({ ...absence, end_date: event.target.value })}
            />
          </Field>
          <Field label="Motif">
            <Input
              value={absence.reason}
              onChange={(event) => setAbsence({ ...absence, reason: event.target.value })}
            />
          </Field>
          <div className="flex items-end">
            <Button
              onClick={requestAbsence}
              disabled={!absence.start_date || !absence.end_date}
              className="w-full"
            >
              Demander
            </Button>
          </div>
        </div>

        {data.data.absences.length > 0 ? (
          <ul className="mt-4 divide-y divide-ink-900/5">
            {data.data.absences.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span>
                  {formatDate(item.start_date)} → {formatDate(item.end_date)}
                  {item.reason ? ` · ${item.reason}` : ""}
                </span>
                <span className="text-xs text-ink-500">{statusLabel(item.status)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-ink-500">Aucune absence enregistrée.</p>
        )}
      </Card>

      <Card>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-teal-800">Sécurité du compte</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <PasswordField
            id="current-password"
            label="Mot de passe actuel"
            required
            autoComplete="current-password"
            value={password.current}
            onChange={(event) => setPassword({ ...password, current: event.target.value })}
          />
          <PasswordField
            id="next-password"
            label="Nouveau mot de passe"
            hint="10 caractères minimum"
            required
            autoComplete="new-password"
            minLength={10}
            value={password.next}
            onChange={(event) => setPassword({ ...password, next: event.target.value })}
          />
          <PasswordField
            id="confirm-password"
            label="Confirmation"
            required
            autoComplete="new-password"
            minLength={10}
            value={password.confirm}
            onChange={(event) => setPassword({ ...password, confirm: event.target.value })}
          />
        </div>
        <Button className="mt-3" onClick={changePassword} disabled={!password.current || password.next.length < 10}>
          Changer le mot de passe
        </Button>
      </Card>
    </div>
  );
}
