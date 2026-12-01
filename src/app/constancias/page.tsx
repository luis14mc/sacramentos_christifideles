'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import AuthenticatedLayout from '@/components/layout/AuthenticatedLayout';
import { PageCard, PageHeader } from '@/components/layout/PageHeader';
import ConstanciaButton from '@/components/sacramentos/ConstanciaButton';
import { usePermissions } from '@/hooks/usePermissions';
import { DocumentArrowDownIcon, MagnifyingGlassIcon, XMarkIcon } from '@heroicons/react/24/outline';

interface PersonaLite {
  numero_identidad: string;
  nombres: string;
  apellidos: string;
}
interface Registro {
  id: string;
  sacramento: string;
  personaPrincipal: PersonaLite | null;
  personaSecundaria: PersonaLite | null;
  fecha: string | null;
  numero_libro: string;
  numero_pagina: string | null;
  numero_registro: string;
}

const SACRAMENTOS: [string, string][] = [
  ['bautismo', 'Bautismo'],
  ['primera_comunion', 'Primera Comunión'],
  ['confirmacion', 'Confirmación'],
  ['matrimonio', 'Matrimonio'],
];
const ETIQUETA = Object.fromEntries(SACRAMENTOS);
const RUTA_DETALLE: Record<string, string> = {
  bautismo: '/bautismos',
  primera_comunion: '/primeras-comuniones',
  confirmacion: '/confirmaciones',
  matrimonio: '/matrimonios',
};
const POR_PAGINA = 20;

const nombre = (p: PersonaLite | null) => (p ? `${p.nombres} ${p.apellidos}` : '—');
const personas = (r: Registro) =>
  r.personaSecundaria ? `${nombre(r.personaSecundaria)} y ${nombre(r.personaPrincipal)}` : nombre(r.personaPrincipal);
const fecha = (f: string | null) => (f ? String(f).slice(0, 10) : '—');
/** Un DNI hondureño: 13 dígitos, con o sin guiones (0801-1990-00001). */
const esDni = (t: string) => /^\d{4}-?\d{4}-?\d{5}$/.test(t.trim());

/**
 * Emitir constancia: elegir sacramento, buscar la partida por persona, DNI,
 * libro o registro, y descargarla o imprimirla en papel de la Curia.
 * Los datos los lee el servidor; aquí solo se elige el registro.
 */
export default function EmitirConstanciaPage() {
  const permisos = usePermissions();
  const [sacramento, setSacramento] = useState('bautismo');
  const [busqueda, setBusqueda] = useState('');
  const [libro, setLibro] = useState('');
  const [registro, setRegistro] = useState('');
  const [pagina, setPagina] = useState(1);
  const [filas, setFilas] = useState<Registro[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPaginas, setTotalPaginas] = useState(0);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seleccion, setSeleccion] = useState<Registro | null>(null);

  const buscar = (paginaSolicitada = 1) => {
    setCargando(true);
    setError(null);
    const p = new URLSearchParams({ sacramento, page: String(paginaSolicitada), pageSize: String(POR_PAGINA) });
    const texto = busqueda.trim();
    if (texto) p.set(esDni(texto) ? 'dni' : 'q', texto);
    if (libro.trim()) p.set('libro', libro.trim());
    if (registro.trim()) p.set('registro', registro.trim());
    fetch(`/api/libros?${p.toString()}`)
      .then(async (r) => {
        if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? 'No se pudo buscar.');
        return r.json();
      })
      .then((d) => {
        setFilas(Array.isArray(d.data) ? d.data : []);
        setTotal(d.total ?? 0);
        setTotalPaginas(d.totalPages ?? 0);
        setPagina(paginaSolicitada);
      })
      .catch((e: Error) => {
        setFilas([]);
        setTotal(0);
        setTotalPaginas(0);
        setError(e.message);
      })
      .finally(() => setCargando(false));
  };

  // Al cambiar de sacramento se limpia la selección y se busca de nuevo.
  useEffect(() => {
    setSeleccion(null);
    buscar(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sacramento]);

  if (!permisos.canGenerateConstancias) {
    return (
      <AuthenticatedLayout>
        <PageCard>
          <p className="text-base-content/70">No tiene permiso para emitir constancias.</p>
        </PageCard>
      </AuthenticatedLayout>
    );
  }

  return (
    <AuthenticatedLayout>
      <div className="space-y-6">
        <PageHeader
          icon={<DocumentArrowDownIcon className="h-6 w-6 text-primary" />}
          title="Emitir constancia"
          subtitle="Busque la partida y descárguela o imprímala en papel de la Curia"
        />

        <PageCard>
          <div role="tablist" className="tabs tabs-boxed mb-4 flex-wrap" aria-label="Sacramento">
            {SACRAMENTOS.map(([valor, etiqueta]) => (
              <button
                key={valor}
                type="button"
                role="tab"
                aria-selected={sacramento === valor}
                className={`tab ${sacramento === valor ? 'tab-active' : ''}`}
                onClick={() => setSacramento(valor)}
              >
                {etiqueta}
              </button>
            ))}
          </div>

          <form
            className="grid grid-cols-1 gap-4 md:grid-cols-6"
            onSubmit={(e) => {
              e.preventDefault();
              buscar(1);
            }}
          >
            <label className="form-control md:col-span-3">
              <span className="label-text mb-1">Nombre o DNI</span>
              <input
                className="input input-bordered w-full"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Ej.: Ana Gómez o 0801-1990-00001"
                autoFocus
              />
            </label>
            <label className="form-control">
              <span className="label-text mb-1">Libro</span>
              <input className="input input-bordered w-full" value={libro} onChange={(e) => setLibro(e.target.value)} inputMode="numeric" />
            </label>
            <label className="form-control">
              <span className="label-text mb-1">Registro</span>
              <input className="input input-bordered w-full" value={registro} onChange={(e) => setRegistro(e.target.value)} inputMode="numeric" />
            </label>
            <div className="flex items-end">
              <button type="submit" className="btn btn-primary w-full" disabled={cargando}>
                <MagnifyingGlassIcon className="h-4 w-4" /> Buscar
              </button>
            </div>
          </form>
        </PageCard>

        {seleccion && (
          <PageCard className="border-primary">
            <div className="flex flex-col gap-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm text-base-content/60">{ETIQUETA[seleccion.sacramento]}</p>
                  <h2 className="text-lg font-semibold">{personas(seleccion)}</h2>
                  <p className="text-sm text-base-content/70">
                    Libro {seleccion.numero_libro} · Folio {seleccion.numero_pagina ?? '—'} · Registro {seleccion.numero_registro} · {fecha(seleccion.fecha)}
                  </p>
                </div>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSeleccion(null)} aria-label="Quitar selección">
                  <XMarkIcon className="h-5 w-5" />
                </button>
              </div>
              {/* key: reinicia el botón (firmante, errores) al cambiar de registro */}
              <ConstanciaButton key={`${seleccion.sacramento}-${seleccion.id}`} sacramento={seleccion.sacramento} id={seleccion.id} />
              <Link href={`${RUTA_DETALLE[seleccion.sacramento]}/${seleccion.id}`} className="link link-hover text-sm text-base-content/70">
                Ver la partida completa
              </Link>
            </div>
          </PageCard>
        )}

        <PageCard padding={false} className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-base-300 px-4 py-3 text-sm text-base-content/70">
            <span>{cargando ? 'Buscando…' : `${total} ${total === 1 ? 'partida' : 'partidas'}`}</span>
            {error && <span role="alert" className="text-error">{error}</span>}
          </div>
          <div className="overflow-x-auto">
            <table className="table table-zebra">
              <thead className="bg-base-200/50">
                <tr>
                  <th>{sacramento === 'matrimonio' ? 'Contrayentes' : 'Persona'}</th>
                  <th>DNI</th>
                  <th>Fecha</th>
                  <th>Libro</th>
                  <th>Folio</th>
                  <th>Registro</th>
                  <th className="text-right">Constancia</th>
                </tr>
              </thead>
              <tbody>
                {!cargando && filas.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-base-content/60">
                      No se encontraron partidas. Pruebe con otro nombre, el DNI o el número de libro.
                    </td>
                  </tr>
                )}
                {filas.map((r) => {
                  const elegida = seleccion?.id === r.id && seleccion.sacramento === r.sacramento;
                  return (
                    <tr key={`${r.sacramento}-${r.id}`} className={elegida ? 'bg-primary/10' : 'hover:bg-base-200/30'}>
                      <td>{personas(r)}</td>
                      <td className="whitespace-nowrap">{r.personaPrincipal?.numero_identidad ?? '—'}</td>
                      <td className="whitespace-nowrap">{fecha(r.fecha)}</td>
                      <td>{r.numero_libro}</td>
                      <td>{r.numero_pagina ?? '—'}</td>
                      <td>{r.numero_registro}</td>
                      <td className="text-right">
                        <button
                          type="button"
                          className={`btn btn-sm ${elegida ? 'btn-primary' : 'btn-outline'}`}
                          onClick={() => {
                            setSeleccion(r);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                        >
                          {elegida ? 'Seleccionada' : 'Seleccionar'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {totalPaginas > 1 && (
            <div className="flex items-center justify-between border-t border-base-300 px-4 py-3 text-sm">
              <button type="button" className="btn btn-sm" disabled={pagina <= 1 || cargando} onClick={() => buscar(pagina - 1)}>
                Anterior
              </button>
              <span>
                Página {pagina} de {totalPaginas}
              </span>
              <button type="button" className="btn btn-sm" disabled={pagina >= totalPaginas || cargando} onClick={() => buscar(pagina + 1)}>
                Siguiente
              </button>
            </div>
          )}
        </PageCard>
      </div>
    </AuthenticatedLayout>
  );
}
