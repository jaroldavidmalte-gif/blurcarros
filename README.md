# NEON BLUR: OVERDRIVE

Proyecto estructurado de forma profesional separado por responsabilidades (`html/`, `css/`, `js/` y configuración de aplicación).

## Estructura de Carpetas

```text
neon-blur-overdrive/
├── index.html              # Punto de entrada principal de la aplicación
├── manifest.webmanifest    # Configuración de aplicación web (modo pantalla completa)
├── package.json            # Metadatos y scripts de ejecución local
├── README.md               # Documentación del proyecto
├── html/
│   └── app.html            # Vista principal HTML organizada en carpeta dedicada
├── css/
│   └── style.css           # Hojas de estilo, HUD neón y diseño responsivo
└── js/
    ├── app.js              # Inicializador de la aplicación
    └── script.js           # Motor 3D (Three.js), físicas, IA, audio y mecánicas de combate
```

## Cómo ejecutar

1. Abre la carpeta `neon-blur-overdrive` en **Visual Studio Code**.
2. Haz clic derecho sobre `index.html` y selecciona **Open with Live Server** (o ejecuta `python -m http.server 5500` en la terminal).
