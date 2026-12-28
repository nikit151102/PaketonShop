import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environment';

export interface ProductSubCategory {
  id: string;
  name: string;
  shortName?: string | null;
  imageInstanceLink?: string | null;
  productCount?: number;
  sortIndex?: number;
  viewType?: number | null;
}

export interface ProductCategory {
  id: string;
  name: string;
  shortName?: string | null;
  imageInstanceLink?: string | null;
  productCount?: number;
  sortIndex?: number;
  subCategories?: ProductSubCategory[];
}

export interface ProductNiche {
  id: string;
  name: string;
  productCount?: number;
  sortIndex?: number;
  imageInstanceLinks?: string[];
  subCategories?: ProductSubCategory[];
}

interface ApiListResponse<T> {
  message: string;
  status: number;
  data: T[];
}

interface ApiItemResponse<T> {
  message: string;
  status: number;
  data: T;
}

@Injectable({ providedIn: 'root' })
export class ProductCategoryService {
  private readonly baseUrl = `${environment.production}/api/Entities`;

  constructor(private http: HttpClient) {}

  /** Категории верхнего уровня вместе с вложенными подкатегориями. */
  getFirstLevelCategories(): Observable<ProductCategory[]> {
    return this.http
      .post<ApiListResponse<ProductCategory>>(
        `${this.baseUrl}/ProductCategory/Filter/FirstLevel`,
        {}
      )
      .pipe(
        map(response =>
          (response.data ?? [])
            .filter(item => !!item && !('isDeleted' in item && (item as any).isDeleted))
            .sort((a, b) => (a.sortIndex ?? 0) - (b.sortIndex ?? 0))
        )
      );
  }

  /** Полная карточка категории; в ответе также находятся subCategories. */
  getCategoryById(id: string): Observable<ProductCategory> {
    return this.http
      .get<ApiItemResponse<ProductCategory>>(
        `${this.baseUrl}/ProductCategory/${encodeURIComponent(id)}`
      )
      .pipe(map(response => response.data));
  }

  /** Список ниш с вложенными категориями. */
  getNiches(page = 0, pageSize = 50): Observable<ProductNiche[]> {
    return this.http
      .post<ApiListResponse<ProductNiche>>(
        `${this.baseUrl}/ProductNiche/Filter`,
        {
          page,
          pageSize,
          sorts: [{ field: 'sortIndex', sortType: 0 }]
        }
      )
      .pipe(map(response => response.data ?? []));
  }
}
