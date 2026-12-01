import {
  HomeIcon,
  DocumentTextIcon,
  CogIcon,
  HeartIcon,
  BookOpenIcon,
  ClipboardDocumentListIcon,
  ShieldCheckIcon,
  UserIcon,
  UserCircleIcon,
  ArrowsRightLeftIcon,
  DocumentArrowDownIcon,
  DocumentDuplicateIcon,
} from '@heroicons/react/24/outline';

import { UserPermissions } from '@/hooks/usePermissions';

export interface NavigationItem {
  name: string;
  href: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  requiredPermission?: keyof UserPermissions;
  roles?: string[]; // Roles específicos que pueden ver esta opción
  /** Submenú: el grupo se muestra si el usuario puede ver al menos una opción. */
  children?: NavigationItem[];
}

// Configuración completa de navegación con permisos
export const navigationConfig: NavigationItem[] = [
  { 
    name: 'Dashboard', 
    href: '/', 
    icon: HomeIcon,
    requiredPermission: 'canViewDashboard'
  },
  { 
    name: 'Personas', 
    href: '/personas', 
    icon: UserIcon,
    requiredPermission: 'canViewPersonas'
  },
  { 
    name: 'Usuarios', 
    href: '/usuarios', 
    icon: ShieldCheckIcon,
    requiredPermission: 'canViewUsuarios'
  },
  {
    name: 'Sacerdotes',
    href: '/sacerdotes',
    icon: UserCircleIcon,
    requiredPermission: 'canViewSacerdotes'
  },
  { 
    name: 'Bautismos', 
    href: '/bautismos', 
    icon: BookOpenIcon,
    requiredPermission: 'canViewSacramentos'
  },
  { 
    name: 'Primera Comunión', 
    href: '/primeras-comuniones',
    icon: HeartIcon,
    requiredPermission: 'canViewSacramentos'
  },
  { 
    name: 'Confirmaciones', 
    href: '/confirmaciones', 
    icon: ClipboardDocumentListIcon,
    requiredPermission: 'canViewSacramentos'
  },
  { 
    name: 'Matrimonios', 
    href: '/matrimonios', 
    icon: HeartIcon,
    requiredPermission: 'canViewSacramentos'
  },
  {
    name: 'Libros',
    href: '/libros',
    icon: BookOpenIcon,
    requiredPermission: 'canViewSacramentos'
  },
  {
    name: 'Constancias',
    href: '/constancias',
    icon: DocumentTextIcon,
    children: [
      {
        name: 'Emitir constancia',
        href: '/constancias',
        icon: DocumentArrowDownIcon,
        requiredPermission: 'canGenerateConstancias',
      },
      {
        name: 'Moldes',
        href: '/configuracion/constancias',
        icon: DocumentDuplicateIcon,
        requiredPermission: 'canViewConfiguracion',
      },
    ],
  },
  {
    name: 'Consultas entre parroquias',
    href: '/consultas',
    icon: ArrowsRightLeftIcon,
    requiredPermission: 'canSolicitarInterop'
  },
  {
    name: 'Auditoría',
    href: '/auditoria',
    icon: ClipboardDocumentListIcon,
    requiredPermission: 'canViewReportes'
  },
  { 
    name: 'Configuración', 
    href: '/configuracion', 
    icon: CogIcon,
    requiredPermission: 'canViewConfiguracion'
  },
];

// Función para filtrar navegación según permisos
export function getFilteredNavigation(
  permissions: UserPermissions,
  items: NavigationItem[] = navigationConfig
): NavigationItem[] {
  const puedeVer = (item: NavigationItem) => !item.requiredPermission || permissions[item.requiredPermission];
  return items.flatMap((item) => {
    if (!puedeVer(item)) return [];
    if (!item.children) return [item];
    const hijos = item.children.filter(puedeVer);
    // Un grupo sin opciones visibles no se muestra.
    return hijos.length > 0 ? [{ ...item, children: hijos }] : [];
  });
}
