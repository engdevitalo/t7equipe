import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export type UserRole = 'ADM' | 'GESTOR' | 'ALMOXARIFADO' | 'USUARIO';

export interface GestorPermissions {
  deliver_tools: boolean;
  view_boxes: boolean;
  manage_requests: boolean;
  view_history: boolean;
  manage_catalog: boolean;
  delete_tools?: boolean;
}

export interface Profile {
  id: string;
  username: string;
  full_name: string;
  role: UserRole;
  job_title: string | null;
  phone: string | null;
  status: 'Livre' | 'Em obra';
  can_request: boolean;
  avatar_url?: string | null;
  permissions: GestorPermissions;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
}

export interface Tool {
  id: string;
  name: string;
  category_id: string | null;
  patrimony: string | null;
  serial_number: string | null;
  status: 'No almoxarifado' | 'Em campo' | 'Em manutenção' | 'Danificado' | 'Extraviado';
  holder_id: string | null;
  field_location: string | null;
  stock_location: string | null;
  description: string | null;
  photo_url: string | null;
  created_at: string;
}

export interface ToolRequest {
  id: string;
  requester_id: string;
  tool_id: string | null;
  tool_name: string;
  quantity: number;
  work_location: string | null;
  notes: string | null;
  status: 'Pendente' | 'Aprovada' | 'Recusada' | 'Entregue';
  handled_by: string | null;
  created_at: string;
}

export interface Movement {
  id: string;
  tool_id: string | null;
  tool_name: string;
  type: 'Entrega' | 'Devolução' | 'Manutenção' | 'Cadastro' | 'Ajuste';
  from_user_id: string | null;
  to_user_id: string | null;
  from_label: string | null;
  to_label: string | null;
  location: string | null;
  receipt_code: string | null;
  receiver_signature: string | null;
  deliverer_signature: string | null;
  created_at: string;
}

export const toInternalEmail = (usernameOrEmail: string) => {
  const clean = usernameOrEmail.trim().toLowerCase();
  return clean.includes('@') ? clean : `${clean}@tech7.local`;
};
