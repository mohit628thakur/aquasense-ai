import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Database, Download, FileSpreadsheet, RefreshCw, Search, UploadCloud, XCircle } from 'lucide-react';

const SAMPLE_CSV = `station_id,station_name,district,depth_m_bgl,observed_at,data_source
DWLR-MP-HBD-09,Hoshangabad Narmada DWLR,Hoshangabad,9.45,2026-12-01T08:00:00Z,REAL
DWLR-MP-HBD-09,Hoshangabad Narmada DWLR,Hoshangabad,9.30,2026-12-02T08:00:00Z,REAL
DWLR-MP-HBD-09,Hoshangabad Narmada DWLR,Hoshangabad,9.12,2026-12-03T08:00:00Z,REAL
`;

export default function UploadDataView({ onUploadSuccess, token, liveTick = 0 }) {
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  // Admin SQLite Database Explorer state
  const [dbOverview, setDbOverview] = useState(null);
  const [activeTable, setActiveTable] = useState('stations');
  const [tableData, setTableData] = useState({ columns: [], rows: [], count: 0 });
  const [dbSearch, setDbSearch] = useState('');
  const [dbLoading, setDbLoading] = useState(false);
  const [dbError, setDbError] = useState('');

  const fetchDatabaseInfo = useCallback(async (tableName = activeTable, query = dbSearch) => {
    if (!token) return;
    setDbLoading(true);
    setDbError('');
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [ovRes, tblRes] = await Promise.all([
        fetch('/api/admin/database/overview', { headers }),
        fetch(`/api/admin/database/table/${tableName}?limit=100&search=${encodeURIComponent(query)}`, { headers }),
      ]);
      if (!ovRes.ok || !tblRes.ok) {
        const errPayload = await (!ovRes.ok ? ovRes : tblRes).json().catch(() => ({}));
        throw new Error(errPayload.detail || 'Failed to load database records.');
      }
      setDbOverview(await ovRes.json());
      setTableData(await tblRes.json());
    } catch (err) {
      setDbError(err.message);
    } finally {
      setDbLoading(false);
    }
  }, [activeTable, dbSearch, token]);

  useEffect(() => {
    fetchDatabaseInfo(activeTable, dbSearch);
  }, [activeTable, fetchDatabaseInfo, liveTick]);

  const handleExportTable = async (tableName) => {
    try {
      const res = await fetch(`/api/admin/database/export/${tableName}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `aquasense_${tableName}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setDbError(`Export error: ${err.message}`);
    }
  };

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'aquasense_sample_dwlr.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setError('');
    setResult(null);

    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.detail || 'Upload failed.');
      } else {
        setResult(data);
        if (onUploadSuccess) onUploadSuccess();
        fetchDatabaseInfo(activeTable, dbSearch);
      }
    } catch (err) {
      setError(`Network error: ${err.message}`);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Upload Historical DWLR Data</h1>
          <p className="page-subtitle">
            Import CSV observations validated by Pandas for columns, missing values, valid depths, and duplicates
          </p>
        </div>
        <button type="button" className="btn btn-outline" onClick={handleDownloadSample}>
          <Download size={16} />
          Download Sample CSV
        </button>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <FileSpreadsheet size={18} color="#0284c7" />
              CSV File Upload
            </h2>
          </div>

          <form onSubmit={handleUpload}>
            <label className="upload-zone" style={{ display: 'block', marginBottom: '1rem' }}>
              <UploadCloud size={36} color="#0284c7" style={{ marginBottom: '0.5rem' }} />
              <div style={{ fontWeight: 600, marginBottom: '0.25rem' }}>
                {file ? file.name : 'Click to choose a DWLR CSV file'}
              </div>
              <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                Required columns: station_id, station_name, district, depth_m_bgl, observed_at, data_source
              </div>
              <input
                type="file"
                accept=".csv"
                style={{ display: 'none' }}
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </label>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={!file || uploading}
              style={{ width: '100%' }}
            >
              {uploading ? 'Validating & Importing...' : 'Upload & Validate CSV'}
            </button>
          </form>

          {error && (
            <div className="alert-item danger" style={{ marginTop: '1rem' }}>
              <div className="alert-head">
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <XCircle size={16} /> Validation Error
                </span>
              </div>
              <div className="alert-msg">{error}</div>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Validation Report</h2>
          </div>

          {!result ? (
            <div className="callout">
              Upload a CSV file to see row-level validation metrics. Valid observations are
              immediately saved to SQLite and reflected across the Dashboard, Map, and Trend Analysis.
            </div>
          ) : (
            <div>
              <div className="alert-item success" style={{ marginBottom: '1rem' }}>
                <div className="alert-head">
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <CheckCircle2 size={16} /> Processed {result.filename}
                  </span>
                </div>
                <div className="alert-msg">
                  Successfully imported {result.inserted_rows} of {result.total_rows} rows.
                </div>
              </div>

              <div className="table-wrap" style={{ marginBottom: '1rem' }}>
                <table>
                  <tbody>
                    <tr>
                      <td>Total Rows in CSV</td>
                      <td style={{ fontWeight: 700 }}>{result.total_rows}</td>
                    </tr>
                    <tr>
                      <td>Inserted Valid Observations</td>
                      <td style={{ fontWeight: 700, color: '#059669' }}>{result.inserted_rows}</td>
                    </tr>
                    <tr>
                      <td>Skipped (Missing Values)</td>
                      <td style={{ fontWeight: 700, color: '#d97706' }}>{result.missing_value_rows}</td>
                    </tr>
                    <tr>
                      <td>Skipped (Invalid Readings / Format)</td>
                      <td style={{ fontWeight: 700, color: '#e11d48' }}>{result.invalid_reading_rows}</td>
                    </tr>
                    <tr>
                      <td>Skipped (Duplicate Observations)</td>
                      <td style={{ fontWeight: 700, color: '#64748b' }}>{result.duplicate_rows}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {result.errors?.length > 0 && (
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: '0.4rem' }}>
                    Sample Validation Notes:
                  </div>
                  <ul style={{ paddingLeft: '1.2rem', fontSize: '0.8rem', color: '#475569' }}>
                    {result.errors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Admin SQLite Database Explorer & Export */}
      <div className="card" style={{ marginTop: '1.25rem' }}>
        <div className="card-header" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <h2 className="card-title">
              <Database size={18} color="#0284c7" />
              SQLite Database Explorer &amp; Export
            </h2>
            <p style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.2rem' }}>
              {dbOverview
                ? `${dbOverview.engine} ${dbOverview.sqlite_version} • ${dbOverview.db_file} (${(dbOverview.size_bytes / 1024).toFixed(1)} KB)`
                : 'Inspect live SQLite tables and export records as CSV'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => fetchDatabaseInfo(activeTable, dbSearch)}
              disabled={dbLoading}
            >
              <RefreshCw size={15} />
              {dbLoading ? 'Refreshing...' : 'Refresh'}
            </button>
            {(activeTable === 'stations' || activeTable === 'readings') && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => handleExportTable(activeTable)}
              >
                <Download size={15} />
                Export {activeTable}.csv
              </button>
            )}
          </div>
        </div>

        {dbOverview && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
              gap: '0.75rem',
              marginBottom: '1rem',
            }}
          >
            {Object.entries(dbOverview.tables).map(([tbl, cnt]) => (
              <div
                key={tbl}
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '0.65rem 0.85rem',
                }}
              >
                <div style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'capitalize' }}>
                  {tbl} rows
                </div>
                <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0f172a' }}>{cnt}</div>
              </div>
            ))}
          </div>
        )}

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.75rem',
            marginBottom: '0.85rem',
          }}
        >
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            {['stations', 'readings', 'users'].map((tbl) => (
              <button
                key={tbl}
                type="button"
                className={`btn ${activeTable === tbl ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setActiveTable(tbl)}
                style={{ textTransform: 'capitalize', padding: '0.4rem 0.85rem', fontSize: '0.84rem' }}
              >
                {tbl}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchDatabaseInfo(activeTable, dbSearch);
            }}
            style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}
          >
            <div style={{ position: 'relative' }}>
              <Search size={14} color="#64748b" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                className="input"
                placeholder={`Filter ${activeTable}...`}
                value={dbSearch}
                onChange={(e) => setDbSearch(e.target.value)}
                style={{ paddingLeft: '2rem', minWidth: '210px', fontSize: '0.84rem' }}
              />
            </div>
            <button type="submit" className="btn btn-outline" style={{ fontSize: '0.84rem' }}>
              Filter
            </button>
          </form>
        </div>

        {dbError && (
          <div className="alert-item danger" style={{ marginBottom: '0.85rem' }}>
            <div className="alert-msg">{dbError}</div>
          </div>
        )}

        <div className="table-wrap" style={{ maxHeight: '360px', overflowY: 'auto' }}>
          <table>
            <thead>
              <tr>
                {tableData.columns.map((col) => (
                  <th key={col}>{col}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tableData.rows.length === 0 ? (
                <tr>
                  <td colSpan={Math.max(1, tableData.columns.length)} style={{ textAlign: 'center', color: '#64748b' }}>
                    {dbLoading ? 'Loading records...' : 'No matching records found.'}
                  </td>
                </tr>
              ) : (
                tableData.rows.map((row, rIdx) => (
                  <tr key={rIdx}>
                    {tableData.columns.map((col) => (
                      <td key={col} style={{ fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                        {row[col] === null || row[col] === undefined ? '—' : String(row[col])}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
