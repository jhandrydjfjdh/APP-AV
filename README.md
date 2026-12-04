# PausaActiva · Plataforma Web de Bienestar y Control de Jornada Remota

Aplicación web full-stack diseñada para gestionar **pausas activas, tiempos de jornada y salud ocupacional** en equipos de trabajo remoto, fundamentada en las recomendaciones ergonómicas de la OMS y la OIT.

## Cómo iniciar la aplicación

```bash
npm start
```

Luego abre en tu navegador: **http://localhost:3001**

> Para modo desarrollo con recarga en caliente (frontend + backend): `npm run dev` (abre `http://localhost:5173`).

## Credenciales iniciales de demostración

| Rol | Usuario | Contraseña | Notas |
|---|---|---|---|
| **Administrador** | `admin` | `Admin2026!` | Acceso completo: usuarios, claves, tiempos, agenda, videos y dashboard |
| **Colaborador** | `maria.gomez` | `Usuario2026!` | Tiene historial de clave anterior (`ClaveAntigua123!`) para probar el validador |
| **Colaborador** | `carlos.ruiz` | `Usuario2026!` | Conectado hoy con pausa activa registrada |
| **Colaborador** | `laura.mendez` | `Usuario2026!` | Conectada hoy |
| **Colaborador** | `andres.silva` | `Usuario2026!` | Listo para probar el botón "Iniciar Hora de Trabajo" |

## Módulos principales

- **Autenticación privada**: Sin auto-registro público; solo el Administrador crea, modifica y desactiva cuentas.
- **Gestión y validación de claves**: Cambiar contraseña, validar si una clave coincide con la actual o con claves anteriores del usuario, bóveda cifrada AES-256-GCM auditable por el Administrador y envío rápido por correo/WhatsApp/portapapeles.
- **Módulo de Colaborador**: Botón *Iniciar Hora de Trabajo*, flujo parametrizado (*Pausa Activa*, *Ir al Baño*, *Almuerzo*, *Break*, *Reportar Falla*), cronómetros regresivos con alerta de exceso y notificaciones con sonido.
- **Centro de Actividades de Pausa Activa**: Videos (YouTube y locales descargados subidos por el Administrador), Micro-lecciones de Inglés con audio nativo y quiz, Descanso Visual 20-20-20, Respiración Consciente (Box 4-4-4-4 / 4-7-8 / 4-6), Movilidad Guiada, Gimnasia Cerebral (Reto Stroop) y Checklist Ergonómico + Hidratación.
- **Panel de Control Administrador**: Monitor en vivo (SSE), métricas y gráficos analíticos, alertas instantáneas con sonido, agenda de pausas activas, parametrización de tiempos, biblioteca de videos y exportación de reportes CSV.
