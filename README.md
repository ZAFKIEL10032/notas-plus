# Notas+ · Plataforma de análisis académico

Proyecto integrador de **Programación Web + Bases de Datos + Estadística Computacional**: una web para gestionar los **exámenes y prácticas** de los alumnos (modelo *Gestión de Exámenes* del grupo) que calcula y grafica sus estadísticas en tiempo real.

**Reglas del modelo:** nota final = 60 % promedio de exámenes + 40 % promedio de prácticas (de cada práctica cuenta el **mejor intento**); se aprueba con 51. Cada grupo tiene un **cupo** que un trigger hace respetar.

```
proyecto-notas/
├── database/   ← scripts de PostgreSQL (ver database/README.md)
└── web/        ← aplicación React
```

## 1. Cómo funciona (la idea antes del código)

Piensa la app como un restaurante:

- **La web (React)** es el salón: lo que el usuario ve y donde interactúa.
- **`services/api.js`** es el mesero: lleva los pedidos y trae las respuestas. Las páginas nunca entran a la cocina.
- **PostgreSQL** es la cocina: guarda los datos y prepara los cálculos (promedios, regresión…) con vistas y funciones.

Además, el mesero tiene un **modo demo**. Si no hay base conectada, sirve los mismos datos de prueba desde la memoria del navegador y hace los cálculos en JavaScript. Así la web funciona aunque todavía no exista Supabase.

## 2. Ejecutar la web

Requisitos: Node.js 20 o superior.

```bash
cd web
npm install
npm run dev          # abre http://localhost:5173
```

Sin configurar nada, arranca en **modo demo** (los cambios se pierden al recargar).

## 3. Conectarla a la base real (Supabase)

1. Crear un proyecto gratuito en supabase.com.
2. En *SQL Editor*, pegar y ejecutar `database/00_instalar_todo_supabase.sql`.
3. En *Project Settings → API*, copiar la **Project URL** y la clave **anon public**.
4. En la carpeta `web/`, copiar `.env.example` como `.env.local` y pegar los dos valores.
5. Reiniciar `npm run dev`. La barra lateral dirá **"Conectado a Supabase"**.

Para editar datos con Supabase hay que iniciar sesión como docente (pantalla **Entrar**), porque así lo exigen las políticas de seguridad (RLS). Sin sesión, la web es de solo lectura.

## 4. Publicar en internet (Vercel)

1. Subir el proyecto a GitHub.
2. En vercel.com → *Add New Project*, elegir el repositorio y poner **Root Directory = `web`**.
3. En *Environment Variables*, agregar `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
4. *Deploy*. El archivo `vercel.json` hace que funcionen las rutas (`/evaluaciones`, `/analisis`…).

## 5. Estructura de la web

```
web/src/
├── components/        piezas reutilizables
│   ├── ui.jsx         tarjetas, botones, inputs, modales, badges
│   ├── Chart.jsx      envoltorio de Apache ECharts con el tema oscuro
│   ├── KpiCard.jsx    tarjeta con número animado
│   ├── SqlButton.jsx  botón "Ver SQL"
│   ├── Layout.jsx     barra lateral / barra inferior en celular
│   └── Toast.jsx      notificaciones
├── pages/             una por pantalla
│   ├── Dashboard.jsx     KPI + 4 gráficos, filtros por grupo y por fuente de notas
│   ├── Alumnos.jsx       inscripción (con cupo), promedios y estado de cada alumno
│   ├── Evaluaciones.jsx  notas de exámenes y de prácticas (intentos), edición en la celda
│   ├── Catalogo.jsx      grupos, exámenes, prácticas y profesores
│   ├── Modelo.jsx        diagrama entidad-relación interactivo
│   ├── Analisis.jsx      descriptiva, histograma, cajas por grupo y dificultad, correlación
│   ├── Prediccion.jsx regresión, simulador y doble verificación SQL vs JS
│   └── LabSQL.jsx     ver y ejecutar cada vista/función
├── services/
│   ├── api.js             elige Supabase o demo (las páginas solo usan esto)
│   ├── supabaseAdapter.js consultas reales (from / rpc)
│   └── demoAdapter.js     base en memoria con los datos de 05_seed.sql
├── lib/
│   ├── estadistica.js     fórmulas en JS (media, cuartiles, regresión…)
│   ├── sqlSnippets.js     SQL que muestra el botón "Ver SQL"
│   └── supabase.js        conexión
├── hooks/useDatos.js      pide datos y los recarga cuando la base cambia
└── data/demo.json         datos de prueba exportados de PostgreSQL
```

## 6. Tecnologías

React 19 · Vite · Tailwind CSS 4 · Apache ECharts 6 · Motion (animaciones) · Lucide (iconos) · React Router · Supabase JS · PostgreSQL.

## 7. Conceptos clave

- **Componente (React):** pieza de interfaz reutilizable, escrita como una función, que recibe datos (props) y devuelve lo que se dibuja en pantalla.
- **Adaptador:** capa intermedia que ofrece siempre las mismas funciones (`getKpis`, `regresion`…), aunque por dentro hable con fuentes distintas (Supabase o la memoria). Permite cambiar la fuente sin tocar las páginas.
- **API REST:** forma de comunicarse con un servidor por internet con peticiones HTTP (GET, POST, PATCH, DELETE) que devuelven datos en JSON; Supabase la genera sola a partir de las tablas.
- **Tiempo real (Realtime):** mecanismo por el que la base avisa a la web cuando un dato cambia, para que la pantalla se actualice sin recargar.

## 8. Funciones de la interfaz

| Función | Dónde | Cómo se usa |
| --- | --- | --- |
| Filtros globales | Dashboard, Análisis | Chips de grupo (paralelo) + selector de fuente: **nota final**, **exámenes** o **prácticas**. Los cálculos los hace PostgreSQL (`fn_kpis`, `fn_histograma`…). Los filtros quedan en la URL. |
| Gráficos que llevan al detalle | Dashboard, Análisis, Predicción | Clic en un examen → sus notas · clic en el histograma → quiénes están en ese rango · clic en un grupo → filtra · clic en un punto de la dispersión → ficha del alumno. |
| Modelo de datos | Modelo de datos | Diagrama entidad-relación interactivo: al tocar una tabla se ven sus columnas, claves (PK/FK), restricciones, relaciones 1:N, triggers, las vistas que la usan y cuántos registros tiene en ese momento. |
| Ficha del alumno | Desde cualquier página | Exámenes y prácticas vs. promedio del curso, intentos, radar + historial de cambios (solo docentes). |
| Buscador global | `Ctrl + K` (o ⌘K) | Busca alumnos (nombre, matrícula o CI), páginas y acciones con el teclado. |
| Tiempo real visible | Todas | Indicador "● En vivo"; las tarjetas destellan y muestran la diferencia (▲ +0,08) cuando otro usuario cambia una nota. |
| Edición en la celda | Evaluaciones | Clic en una nota → escribir → Enter guarda, Esc cancela. |
| Deshacer | Evaluaciones | Después de editar o borrar una nota, el aviso trae el botón "Deshacer". |
| Importar / exportar | Evaluaciones, Alumnos | CSV de exámenes (`matricula;nro_examen;nota`) o de prácticas (`matricula;cod_practica;fecha;nota`) con vista previa y validación; exportación lista para Excel. |
| Cupo de grupos | Alumnos, Catálogo | Barra de ocupación; si el grupo está lleno, el trigger rechaza la inscripción y la web muestra su mensaje. |
| Modo claro / oscuro | Barra lateral o buscador | Recuerda la preferencia; la primera vez sigue la del sistema. |
| Celular | Todas | Tablas convertidas en tarjetas, menú inferior y barra superior compacta. |
| Accesibilidad | Todas | Navegación completa con teclado, foco visible, ventanas que atrapan el foco, etiquetas para lectores de pantalla y respeto a "reducir movimiento". |
| Banda de confianza | Predicción | ¿Practicar ayuda en los exámenes? x = promedio de prácticas, prácticas hechas o intentos extra; y = promedio de exámenes. Incluye intervalo del 95 %. |
