-- ===================================================
-- SRT MOTORS - SCRIPT DE BANCO DE DADOS (SUPABASE SQL)
-- ===================================================

-- 1. Criar Tabela de Participantes / Cotas
CREATE TABLE IF NOT EXISTS public.participantes (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    nome TEXT NOT NULL,
    id_game TEXT NOT NULL,
    discord_id TEXT NOT NULL,
    valor_pago NUMERIC(10,2) NOT NULL,
    numero_sorte INT4 NOT NULL UNIQUE,
    comprovante_url TEXT NOT NULL
);

-- 2. Habilitar Segurança por Nível de Linha (RLS)
ALTER TABLE public.participantes ENABLE ROW LEVEL SECURITY;

-- 3. Políticas de Acesso
-- Permitir inserção pública (para participantes se cadastrarem)
CREATE POLICY "Permitir cadastro de participantes" 
ON public.participantes 
FOR INSERT 
WITH CHECK (true);

-- Permitir leitura pública para verificar cotas/ganhadores
CREATE POLICY "Permitir leitura publica de participantes" 
ON public.participantes 
FOR SELECT 
USING (true);

-- Nota: Certifique-se de criar o Bucket 'comprovantes' no menu Storage do Supabase e marcá-lo como Public.
