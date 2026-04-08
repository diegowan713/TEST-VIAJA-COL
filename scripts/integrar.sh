#!/bin/bash
# ============================================================
# Script de Integración — VIAJA-COL
# Ejecutar desde la raíz del repo clonado
# Uso: bash integrar.sh /ruta/al/paquete-descargado
# ============================================================

set -e

PAQUETE_DIR="${1:-.}"
REPO_DIR="$(pwd)"

echo "╔══════════════════════════════════════════════════╗"
echo "║   🚗 VIAJA-COL — Integración Backend + Frontend ║"
echo "╚══════════════════════════════════════════════════╝"
echo ""
echo "📁 Repo: $REPO_DIR"
echo "📦 Paquete: $PAQUETE_DIR"
echo ""

# ============================================================
# 1. Copiar el backend a /server
# ============================================================
echo "📋 [1/5] Copiando backend a /server..."
mkdir -p "$REPO_DIR/server"
cp -r "$PAQUETE_DIR/server/"* "$REPO_DIR/server/"
echo "   ✅ Backend copiado"

# ============================================================
# 2. Copiar archivos de integración del frontend
# ============================================================
echo "📋 [2/5] Agregando archivos de integración al frontend..."

# API service
mkdir -p "$REPO_DIR/src/services"
cp "$PAQUETE_DIR/frontend-files/src/services/api.ts" "$REPO_DIR/src/services/api.ts"
echo "   ✅ src/services/api.ts"

# Auth hook
cp "$PAQUETE_DIR/frontend-files/src/hooks/useAuth.ts" "$REPO_DIR/src/hooks/useAuth.ts"
echo "   ✅ src/hooks/useAuth.ts"

# Realtime hook
cp "$PAQUETE_DIR/frontend-files/src/hooks/useRealtimeSolicitudes.ts" "$REPO_DIR/src/hooks/useRealtimeSolicitudes.ts"
echo "   ✅ src/hooks/useRealtimeSolicitudes.ts"

# Login page
cp "$PAQUETE_DIR/frontend-files/src/pages/Login.tsx" "$REPO_DIR/src/pages/Login.tsx"
echo "   ✅ src/pages/Login.tsx"

# Autorizador (Rol 4) — páginas nuevas
mkdir -p "$REPO_DIR/src/pages/autorizador"
cp "$PAQUETE_DIR/frontend-files/src/pages/autorizador/"*.tsx "$REPO_DIR/src/pages/autorizador/"
echo "   ✅ src/pages/autorizador/ (3 páginas)"

# Autorizador layout
mkdir -p "$REPO_DIR/src/components/autorizador"
cp "$PAQUETE_DIR/frontend-files/src/components/autorizador/AutorizadorLayout.tsx" "$REPO_DIR/src/components/autorizador/AutorizadorLayout.tsx"
echo "   ✅ src/components/autorizador/AutorizadorLayout.tsx"

# .env.example
cp "$PAQUETE_DIR/frontend-files/.env.example" "$REPO_DIR/.env.example"
echo "   ✅ .env.example"

# ============================================================
# 3. Actualizar App.tsx
# ============================================================
echo "📋 [3/5] Actualizando App.tsx con rutas de autorizador y login..."
cp "$REPO_DIR/src/App.tsx" "$REPO_DIR/src/App.tsx.backup"
cp "$PAQUETE_DIR/frontend-files/src/App.tsx.new" "$REPO_DIR/src/App.tsx"
echo "   ✅ App.tsx actualizado (backup en App.tsx.backup)"

# ============================================================
# 4. Verificar estructura
# ============================================================
echo "📋 [4/5] Verificando estructura..."
echo ""
echo "   📂 Archivos nuevos del frontend:"
for f in src/services/api.ts src/hooks/useAuth.ts src/hooks/useRealtimeSolicitudes.ts src/pages/Login.tsx src/pages/autorizador/AutorizadorDashboard.tsx src/pages/autorizador/AutorizadorSolicitudes.tsx src/pages/autorizador/AutorizadorEmpleados.tsx src/components/autorizador/AutorizadorLayout.tsx; do
  if [ -f "$REPO_DIR/$f" ]; then
    echo "   ✅ $f"
  else
    echo "   ❌ FALTA: $f"
  fi
done
echo ""
echo "   📂 Backend (/server):"
for f in server/src/index.ts server/src/services/whatsapp.service.ts server/src/services/tarifa.service.ts server/src/webhooks/whatsapp.webhook.ts server/supabase/migrations/001_schema.sql; do
  if [ -f "$REPO_DIR/$f" ]; then
    echo "   ✅ $f"
  else
    echo "   ❌ FALTA: $f"
  fi
done

# ============================================================
# 5. Resumen
# ============================================================
echo ""
echo "╔══════════════════════════════════════════════════╗"
echo "║   ✅ INTEGRACIÓN COMPLETADA                      ║"
echo "╚══════════════════════════════════════════════════╝"
echo ""
echo "📌 Próximos pasos:"
echo "   1. Crea un proyecto en Supabase (supabase.com)"
echo "   2. Ejecuta las migraciones SQL en orden:"
echo "      - server/supabase/migrations/001_schema.sql"
echo "      - server/supabase/migrations/002_rls_policies.sql"
echo "      - server/supabase/migrations/003_functions.sql"
echo "   3. Copia .env.example a .env y completa los valores"
echo "   4. Crea server/.env con las credenciales del backend"
echo "   5. git add . && git commit -m 'Integrar backend + autorizador + auth'"
echo "   6. git push origin main"
echo ""
echo "   Para el backend: cd server && npm install && npm run dev"
echo "   Para el frontend: npm install && npm run dev"
echo ""
