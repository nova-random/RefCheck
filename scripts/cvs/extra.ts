// Two more demo PDFs, written by hand and not taken from any Nova profile: fictional people, same layouts
// as the generated ones. Run from the repo root: npx tsx scripts/cvs/extra.ts
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PLANTILLAS, type Vista } from "./plantillas";

const CHROME = process.env.CHROME_BIN || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const T = { perfil: "Perfil", exp: "Experiencia", form: "Formación", comp: "Competencias", idi: "Idiomas" };

const CVS: { fichero: string; plantilla: string; vista: Vista }[] = [
  {
    fichero: "CV_Irene_S.pdf",
    plantilla: "minimal",
    vista: {
      nombre: "Irene S.",
      titular: "Desarrolladora backend",
      ciudad: "Madrid",
      email: "irene.s41@buzon.example",
      resumen:
        "Siete años desarrollando servicios backend en Java y Go para pagos y logística. Me gusta el código que se puede mantener: pruebas, observabilidad y despliegues pequeños.",
      exp: [
        {
          puesto: "Desarrolladora backend sénior",
          empresa: "Pagora",
          ciudad: "Madrid",
          fechas: "03/2023 – actualidad",
          desc: "Plataforma de pagos para comercio online",
          bullets: [
            "Servicio de conciliación de cobros en Go sobre Kafka y PostgreSQL",
            "Reduje de 40 a 12 minutos el cierre diario de conciliaciones",
            "Guardias y post mortems del equipo de pagos",
          ],
        },
        {
          puesto: "Desarrolladora backend",
          empresa: "Rutalia Logística",
          ciudad: "Madrid",
          fechas: "09/2019 – 02/2023",
          desc: "Operador logístico de última milla",
          bullets: ["API de seguimiento de envíos en Java y Spring Boot", "Migración de un monolito a tres servicios en AWS"],
        },
        {
          puesto: "Desarrolladora junior",
          empresa: "Tecnalis Consultoría",
          ciudad: "Madrid",
          fechas: "07/2017 – 08/2019",
          desc: "",
          bullets: ["Mantenimiento de aplicaciones Java para clientes de banca"],
        },
      ],
      formacion: ["Grado en Ingeniería Informática, Universidad Complutense de Madrid (2013–2017)", "AWS Certified Developer – Associate (2022)"],
      competencias: ["Go", "Java", "Spring Boot", "PostgreSQL", "Kafka", "AWS", "Docker", "Kubernetes"],
      idiomas: ["Español (nativo)", "Inglés (C1)"],
      color: "#1F5F8B",
      t: T,
    },
  },
  {
    fichero: "CV_Tomas_R.pdf",
    plantilla: "dos_columnas",
    vista: {
      nombre: "Tomás R.",
      titular: "Head of Product, experiencia de cliente",
      ciudad: "Barcelona",
      email: "tomas.r27@buzon.example",
      resumen:
        "Diez años en producto digital, los últimos cinco centrado en la experiencia de cliente: autoservicio, soporte y retención. He liderado equipos de producto en SaaS y en comercio electrónico.",
      exp: [
        {
          puesto: "Head of Product",
          empresa: "Clienta Software",
          ciudad: "Barcelona",
          fechas: "01/2024 – actualidad",
          desc: "SaaS de atención al cliente para pymes",
          bullets: [
            "Dirijo un equipo de tres product managers y doce ingenieros",
            "Lancé el portal de autoservicio: un 35 % menos de tickets",
          ],
        },
        {
          puesto: "Senior Product Manager",
          empresa: "Mercadia",
          ciudad: "Barcelona",
          fechas: "02/2020 – 12/2023",
          desc: "Marketplace de electrónica y hogar",
          bullets: ["Producto de posventa: devoluciones, garantías y chat de soporte", "Subí el NPS de posventa de 21 a 44"],
        },
        {
          puesto: "Product Owner",
          empresa: "Viajes Brisa",
          ciudad: "Barcelona",
          fechas: "05/2016 – 01/2020",
          desc: "Agencia de viajes online",
          bullets: ["Backlog del área de reservas y atención al viajero"],
        },
      ],
      formacion: ["Grado en Administración y Dirección de Empresas, Universitat Pompeu Fabra", "Máster en Producto Digital, ESADE"],
      competencias: ["Discovery", "Roadmap", "Customer experience", "Analítica de producto", "SQL", "Jira"],
      idiomas: ["Español y catalán (nativos)", "Inglés (C1)", "Francés (B1)"],
      color: "#3E6B48",
      t: T,
    },
  },
];

const tmp = mkdtempSync(path.join(tmpdir(), "cv-extra-"));
for (const cv of CVS) {
  const pl = PLANTILLAS.find((p) => p.nombre === cv.plantilla)!;
  const html = path.join(tmp, cv.fichero.replace(/\.pdf$/, ".html"));
  writeFileSync(html, pl.render(cv.vista));
  const out = path.join(process.cwd(), "data", "cvs", "demo", cv.fichero);
  execFileSync(CHROME, ["--headless=new", "--disable-gpu", "--no-pdf-header-footer", `--print-to-pdf=${out}`, `file://${html}`], { stdio: "ignore", timeout: 60_000 });
  console.log(out);
}
