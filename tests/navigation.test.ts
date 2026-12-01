import { describe, it, expect } from 'vitest';
import { getFilteredNavigation, type NavigationItem } from '@/config/navigation';
import { getPermissionsForRole } from '@/lib/permissions';

const constancias = (rol: string) =>
  getFilteredNavigation(getPermissionsForRole(rol)).find((i) => i.name === 'Constancias');

describe('menú · Constancias', () => {
  it('el administrador ve "Emitir constancia" y "Moldes"', () => {
    expect(constancias('super admin')?.children?.map((h) => h.name)).toEqual(['Emitir constancia', 'Moldes']);
  });

  it('la secretaria ve solo "Emitir constancia"', () => {
    expect(constancias('secretaria')?.children?.map((h) => h.name)).toEqual(['Emitir constancia']);
  });

  it('solo lectura no ve el grupo', () => {
    expect(constancias('solo lectura')).toBeUndefined();
  });

  it('un grupo sin opciones visibles desaparece y los ítems sin permiso se filtran', () => {
    const items: NavigationItem[] = [
      { name: 'Público', href: '/a', icon: () => null },
      { name: 'Grupo', href: '/g', icon: () => null, children: [{ name: 'Hijo', href: '/g/h', icon: () => null, requiredPermission: 'canManageConfiguracion' }] },
    ];
    const resultado = getFilteredNavigation(getPermissionsForRole('catequista'), items);
    expect(resultado.map((i) => i.name)).toEqual(['Público']);
  });
});
