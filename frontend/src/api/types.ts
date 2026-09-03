export type PublicRaffle = {
  id: number;
  slug: string;
  title: string;
  description: string | null;
  draw_at: string;
  ticket_value_amount: number;
  currency: string;
};

export type Prize = {
  id: number;
  prize_order: number;
  title: string;
  description: string | null;
  al_agua_offset: number;
};

export type Student = {
  id: number;
  display_name: string;
  booklets: Booklet[];
};

export type Booklet = {
  id: number;
  sequence: number;
  label: string | null;
};

export type RafflePublicDetail = PublicRaffle & {
  prizes: Prize[];
  students: Student[];
};

export type Ticket = {
  id: number;
  student_id: number;
  booklet_id: number;
  number: number;
  status: "available" | "reserved" | "paid" | "blocked";
};

export type AuthUser = {
  id: number;
  name: string;
  email: string;
  role: "admin" | "organizer";
  created_at?: string;
};

export type Raffle = {
  id: number;
  slug: string;
  title: string;
  description: string | null;
  visibility: "public" | "private";
  draw_at: string;
  ticket_value_amount: number;
  currency: string;
  reserve_ttl_minutes: number;
  owner_user_id: number;
  owner?: { id: number; name: string; email: string };
  created_at?: string;
  updated_at?: string;
};

export type RaffleBooklet = Booklet & {
  tickets?: Pick<Ticket, "id" | "number" | "status">[];
};

export type RaffleStudent = Student & {
  booklets: RaffleBooklet[];
};

export type Reservation = {
  id: number;
  buyer_name: string;
  buyer_email: string | null;
  buyer_phone: string | null;
  status: "active" | "confirmed" | "expired";
  expires_at: string;
};

export type Payment = {
  id: number;
  method: string;
  reference: string | null;
  status: "pending" | "validated" | "rejected";
  created_at?: string;
  validated_at?: string | null;
  reservation?: Reservation | null;
};

export type RaffleAdminDetail = Raffle & {
  prizes: Prize[];
  students: RaffleStudent[];
  reservations: Reservation[];
  payments: Payment[];
};

