import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environment';

export interface SubCategory {
  id: string;
  name: string;
  sortIndex: number
}

export interface Category {
  id: string;
  code: number;
  name: string;
  description: string;
  superCategoryId: string | null;
  subCategories: SubCategory[];
  productCount: number | null;
  createDateTime: string;
  changeDateTime: string;
  sortIndex: number
}

export interface CategoryResponse {
  message: string;
  status: number;
  data: Category[];
}

export interface CategoryByIdResponse {
  message: string;
  status: number;
  data: Category; // одна категория
}

@Injectable({
  providedIn: 'root',
})
export class CategoryService {
  private baseUrl = `${environment.production}/api/Entities/ProductCategory`;

  constructor(private http: HttpClient) { }

  private getHeaders(): HttpHeaders {
    const token = localStorage.getItem('auth_token');
    return new HttpHeaders({
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      accept: 'text/plain',
    });
  }

  // категории первого уровня
  getFirstLevelCategories(): Observable<CategoryResponse> {
    return this.http.post<CategoryResponse>(
      `${this.baseUrl}/Filter/FirstLevel`,
      {},
      { headers: this.getHeaders() },
    ).pipe(
      map((response) => {
        const sorted = [...response.data].sort((a, b) => {
          const aHas = a.sortIndex !== null && a.sortIndex !== undefined;
          const bHas = b.sortIndex !== null && b.sortIndex !== undefined;

          // Категории без sortIndex — в конец
          if (!aHas && !bHas) return 0;
          if (!aHas) return 1;
          if (!bHas) return -1;

          return a.sortIndex - b.sortIndex;
        });

        return { ...response, data: sorted };
      }),
    );
  }

  // категория по id
  getCategoryById(id: string): Observable<CategoryByIdResponse> {
    return this.http
      .get<CategoryByIdResponse>(
        `${environment.production}/api/Entities/ProductCategory/${id}`,
        { headers: this.getHeaders() },
      )
      .pipe(
        map((response) => {
          const subCategories = [...(response.data.subCategories ?? [])].sort((a, b) => {
            const aHas = a.sortIndex !== null && a.sortIndex !== undefined;
            const bHas = b.sortIndex !== null && b.sortIndex !== undefined;

            // Категории без sortIndex — в конец
            if (!aHas && !bHas) return 0;
            if (!aHas) return 1;
            if (!bHas) return -1;

            return a.sortIndex - b.sortIndex;
          });

          return {
            ...response,
            data: { ...response.data, subCategories },
          };
        }),
      );
  }

}
