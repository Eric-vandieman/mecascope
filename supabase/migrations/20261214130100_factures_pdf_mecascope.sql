-- Immutable presentation data for new invoice documents, private under existing RLS.
alter table public.meca_factures_directes
 add column document_data jsonb,
 add column pdf_envoi_tente_le timestamptz,
 add column pdf_envoye_le timestamptz,
 add column pdf_resend_id text,
 add constraint meca_factures_document_size check (document_data is null or octet_length(document_data::text) < 8000);
