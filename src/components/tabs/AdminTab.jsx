import React, { useState, useEffect, useCallback } from 'react';
import { Search, Plus, RefreshCw, Pencil, Trash2, X } from 'lucide-react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Badge } from '../ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import { cn } from '../../lib/utils';
import { toast } from 'sonner';

function authHeaders(extra = {}) {
  const token = localStorage.getItem('csat_token');
  return { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}`, ...extra };
}

export function AdminTab() {
  const [subTab, setSubTab] = useState('customers');
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [editingRow, setEditingRow] = useState(null);
  const [editData, setEditData] = useState({});
  const [showAddModal, setShowAddModal] = useState(false);
  const [newRecord, setNewRecord] = useState({
    vertical: '', account: '', project: '', customer: '', designation: '', email: '',
    quarter: '', engagement_type: '', status: 'Active'
  });
  const perPage = 20;

  const loadRecords = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/projects', { headers: authHeaders() });
      const data = await res.json();
      if (data.success) setRecords(data.data);
    } catch (e) {
      console.error(e);
      toast.error('Failed to load records');
    }
    setLoading(false);
  }, []);

  useEffect(() => { loadRecords(); }, [loadRecords]);

  const handleEdit = (row) => {
    setEditingRow(row.id);
    setEditData({ ...row });
  };

  const handleSave = async () => {
    try {
      // Only send project-level fields (customer arrays are read-only)
      const payload = {
        vertical: editData.vertical,
        account: editData.account,
        project: editData.project,
        quarter: editData.quarter,
        engagement_type: editData.engagement_type,
        status: editData.status,
      };
      const res = await fetch(`/api/projects/${editingRow}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        toast.success('Project updated successfully');
        setEditingRow(null);
        // Refresh data immediately (UPDATE is immediately consistent)
        await loadRecords();
      } else {
        toast.error(data.error || 'Failed to save');
      }
    } catch (e) {
      console.error(e);
      toast.error('Error saving record');
    }
  };

  const handleArchive = async (id) => {
    if (!window.confirm('Archive this record?')) return;
    try {
      const res = await fetch(`/api/projects/${id}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      const data = await res.json();
      if (data.success) {
        toast.success('Record archived - refreshing...');
        // Optimistically remove from local state
        setRecords(records.filter(r => r.id !== id));
        // Wait for BigQuery to propagate changes
        setTimeout(() => loadRecords(), 4000);
      } else {
        toast.error(data.error || 'Failed to archive');
      }
    } catch (e) {
      console.error(e);
      toast.error('Error archiving record');
    }
  };

  const handleAdd = async () => {
    if (!newRecord.vertical || !newRecord.account || !newRecord.project || !newRecord.customer || !newRecord.email) {
      toast.error('Please fill required fields');
      return;
    }
    try {
      const res = await fetch('/api/admin/customer', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          customerName: newRecord.customer,
          customerEmail: newRecord.email,
          customerRole: newRecord.designation,
          projectName: newRecord.project,
          vertical: newRecord.vertical,
          account: newRecord.account,
          bookingQuarter: newRecord.quarter,
          workType: newRecord.engagement_type,
        }),
      });
      const data = await res.json();
      if (data.success) {
        toast.success('Record added successfully');
        setShowAddModal(false);
        setNewRecord({
          vertical: '', account: '', project: '', customer: '', designation: '', email: '',
          quarter: '', engagement_type: '', status: 'Active'
        });
        // Refresh data immediately (UPDATE is immediately consistent)
        await loadRecords();
      } else {
        toast.error(data.error || 'Failed to add record');
      }
    } catch (e) {
      console.error(e);
      toast.error('Error adding record');
    }
  };

  // Filter records by tab and search
  const filtered = records
    .filter(r => {
      if (subTab === 'customers') {
        return r.customer && r.customer.trim() !== '';
      }
      return true;
    })
    .filter(r => {
      if (!search) return true;
      const q = search.toLowerCase();
      return Object.values(r).some(v => String(v || '').toLowerCase().includes(q));
    });

  // For Customers tab: flat list (one row per customer)
  const customersView = filtered;

  // For Projects tab: group by project, show project-centric view
  const projectsView = React.useMemo(() => {
    const projectMap = {};
    records.forEach(r => {
      const projName = r.project || 'Unnamed Project';
      if (!projectMap[projName]) {
        projectMap[projName] = {
          id: `proj-${projName}`,
          vertical: r.vertical || '',
          account: r.account || '',
          project: projName,
          stakeholders: [],
          status: r.status || 'Active'
        };
      }
      // Use full customer arrays if available, otherwise fall back to single customer
      const names = r.customer_names && Array.isArray(r.customer_names) ? r.customer_names : (r.customer ? [r.customer] : []);
      const emails = r.emails && Array.isArray(r.emails) ? r.emails : (r.email ? [r.email] : []);
      const roles = r.customer_roles && Array.isArray(r.customer_roles) ? r.customer_roles : (r.customer_role ? [r.customer_role] : []);

      for (let i = 0; i < names.length; i++) {
        if (names[i] && String(names[i]).trim()) {
          projectMap[projName].stakeholders.push({
            customer: names[i],
            email: emails[i] || '',
            customer_role: roles[i] || ''
          });
        }
      }
    });

    // Filter projects by search
    let projects = Object.values(projectMap).sort((a, b) => a.project.localeCompare(b.project));
    if (search) {
      const q = search.toLowerCase();
      projects = projects.filter(p =>
        p.project.toLowerCase().includes(q) ||
        p.vertical.toLowerCase().includes(q) ||
        p.account.toLowerCase().includes(q) ||
        p.stakeholders.some(s => s.customer.toLowerCase().includes(q) || s.email.toLowerCase().includes(q))
      );
    }
    return projects;
  }, [records, search]);

  // Select data based on active tab
  const currentData = subTab === 'projects' ? projectsView : customersView;
  const totalPages = Math.ceil(currentData.length / perPage);
  const paginated = currentData.slice((page - 1) * perPage, page * perPage);

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-border">
        <div>
          <h1 className="text-lg font-bold">Admin Portal</h1>
          <p className="text-xs text-muted-foreground mt-0.5">{filtered.length} records</p>
        </div>
        <div className="flex items-center gap-3">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search records..."
              className="w-60 pl-9 h-9 text-sm"
            />
          </div>

          {/* Add button */}
          <Button onClick={() => setShowAddModal(true)} size="sm" className="gap-1">
            <Plus className="h-4 w-4" />
            Add Record
          </Button>

          {/* Refresh */}
          <Button onClick={loadRecords} variant="outline" size="icon" className="h-9 w-9">
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Sub-tabs */}
      <Tabs value={subTab} onValueChange={(v) => { setSubTab(v); setPage(1); }} className="px-6 pt-4">
        <TabsList className="grid w-[300px] grid-cols-2">
          <TabsTrigger value="customers">Customers</TabsTrigger>
          <TabsTrigger value="projects">Projects</TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Table */}
      <div className="flex-1 overflow-auto">
        {loading ? (
          <div className="flex items-center justify-center h-40">
            <div className="animate-spin h-6 w-6 border-2 border-primary border-t-transparent rounded-full"></div>
          </div>
        ) : (
          <Table>
            <TableHeader className="sticky top-0 bg-background/95 backdrop-blur-sm">
              <TableRow>
                <TableHead className="text-xs">#</TableHead>
                <TableHead className="text-xs">Vertical</TableHead>
                <TableHead className="text-xs">Account</TableHead>
                {subTab === 'projects' ? (
                  <>
                    <TableHead className="text-xs">Project</TableHead>
                    <TableHead className="text-xs text-center">Stakeholders</TableHead>
                  </>
                ) : (
                  <>
                    <TableHead className="text-xs">Project</TableHead>
                    <TableHead className="text-xs">Client Name</TableHead>
                    <TableHead className="text-xs">Designation</TableHead>
                    <TableHead className="text-xs">Email</TableHead>
                  </>
                )}
                <TableHead className="text-xs">Status</TableHead>
                <TableHead className="text-xs">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginated.map((r, idx) => (
                <TableRow key={r.id || idx} className="hover:bg-muted/50">
                  <TableCell className="text-xs text-muted-foreground">
                    {(page - 1) * perPage + idx + 1}
                  </TableCell>

                  {subTab === 'projects' ? (
                    <>
                      <TableCell className="text-xs">
                        <Badge variant="outline" className="text-xs">{r.vertical}</Badge>
                      </TableCell>
                      <TableCell className="text-sm text-foreground">{r.account}</TableCell>
                      <TableCell className="text-sm text-muted-foreground max-w-[200px] truncate" title={r.project}>{r.project}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant="secondary" className="text-xs">{r.stakeholders.length}</Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-xs",
                            r.status === 'Active' ? 'border-green-500/30 text-green-600' :
                            r.status === 'Archived' ? 'border-slate-500/30 text-slate-600' :
                            'border-amber-500/30 text-amber-600'
                          )}
                        >
                          {r.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs flex gap-1">
                        <Button variant="ghost" size="sm" className="h-6 px-2 text-slate-600 cursor-not-allowed" disabled>
                          View
                        </Button>
                      </TableCell>
                    </>
                  ) : editingRow === r.id ? (
                    <>
                      <TableCell className="py-2">
                        <Input
                          value={editData.vertical || ''}
                          onChange={e => setEditData({...editData, vertical: e.target.value})}
                          className="h-7 text-xs"
                        />
                      </TableCell>
                      <TableCell className="py-2">
                        <Input
                          value={editData.account || ''}
                          onChange={e => setEditData({...editData, account: e.target.value})}
                          className="h-7 text-xs"
                        />
                      </TableCell>
                      <TableCell className="py-2">
                        <Input
                          value={editData.project || ''}
                          onChange={e => setEditData({...editData, project: e.target.value})}
                          className="h-7 text-xs"
                        />
                      </TableCell>
                      <TableCell className="py-2 text-xs text-muted-foreground italic">
                        {r.customer || '—'}
                        <div className="text-[10px] mt-0.5">Read-only: Use Projects tab to add customers</div>
                      </TableCell>
                      <TableCell className="py-2 text-xs text-muted-foreground italic">
                        {r.customer_role || '—'}
                      </TableCell>
                      <TableCell className="py-2 text-xs text-muted-foreground italic">
                        {r.email || '—'}
                      </TableCell>
                      <TableCell className="py-2">
                        <Select value={editData.status || 'Active'} onValueChange={val => setEditData({...editData, status: val})}>
                          <SelectTrigger className="h-7 w-24 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Active">Active</SelectItem>
                            <SelectItem value="Archived">Archived</SelectItem>
                            <SelectItem value="Completed">Completed</SelectItem>
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell className="py-2 flex gap-1">
                        <Button onClick={handleSave} size="sm" className="h-6 text-xs px-2">Save</Button>
                        <Button onClick={() => setEditingRow(null)} variant="ghost" size="sm" className="h-6 text-xs px-2">Cancel</Button>
                      </TableCell>
                    </>
                  ) : (
                    <>
                      <TableCell className="text-xs">
                        <Badge variant="outline" className="text-xs">{r.vertical}</Badge>
                      </TableCell>
                      <TableCell className="text-sm text-foreground">{r.account}</TableCell>
                      <TableCell className="text-sm text-muted-foreground max-w-[200px] truncate" title={r.project}>{r.project}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{r.customer || '—'}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{r.customer_role || '—'}</TableCell>
                      <TableCell className="text-xs text-primary truncate max-w-[150px]">{r.email || '—'}</TableCell>
                      <TableCell className="text-xs">
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-xs",
                            r.status === 'Active' ? 'border-green-500/30 text-green-600' :
                            r.status === 'Archived' ? 'border-slate-500/30 text-slate-600' :
                            'border-amber-500/30 text-amber-600'
                          )}
                        >
                          {r.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs flex gap-1">
                        <Button onClick={() => handleEdit(r)} variant="ghost" size="sm" className="h-6 px-2 text-blue-600 hover:text-blue-700">
                          <Pencil className="h-3 w-3" />
                        </Button>
                        <Button onClick={() => handleArchive(r.id)} variant="ghost" size="sm" className="h-6 px-2 text-red-600 hover:text-red-700">
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </TableCell>
                    </>
                  )}
                </TableRow>
              ))}
              {paginated.length === 0 && (
                <TableRow>
                  <TableCell colSpan={9} className="px-6 py-12 text-center text-muted-foreground text-sm">
                    {subTab === 'projects' ? 'No projects found' : 'No customers found'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="px-6 py-3 border-t border-border flex items-center justify-between">
          <p className="text-xs text-muted-foreground">
            Page {page} of {totalPages} · {subTab === 'projects' ? projectsView.length : customersView.length} total
          </p>
          <div className="flex items-center gap-1">
            <Button
              onClick={() => setPage(1)}
              disabled={page === 1}
              variant="outline"
              size="sm"
              className="h-8 text-xs px-2"
            >
              First
            </Button>
            <Button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
              variant="outline"
              size="sm"
              className="h-8 text-xs px-2"
            >
              Previous
            </Button>

            {/* Page numbers */}
            {(() => {
              const pages = [];
              let start = Math.max(1, page - 2);
              let end = Math.min(totalPages, page + 2);
              if (end - start < 4) {
                if (start === 1) end = Math.min(totalPages, start + 4);
                else start = Math.max(1, end - 4);
              }
              for (let i = start; i <= end; i++) {
                pages.push(
                  <Button
                    key={i}
                    onClick={() => setPage(i)}
                    variant={i === page ? 'default' : 'outline'}
                    size="sm"
                    className="h-8 text-xs px-2"
                  >
                    {i}
                  </Button>
                );
              }
              return pages;
            })()}

            <Button
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              variant="outline"
              size="sm"
              className="h-8 text-xs px-2"
            >
              Next
            </Button>
            <Button
              onClick={() => setPage(totalPages)}
              disabled={page === totalPages}
              variant="outline"
              size="sm"
              className="h-8 text-xs px-2"
            >
              Last
            </Button>
          </div>
        </div>
      )}

      {/* Add Modal */}
      <Dialog open={showAddModal} onOpenChange={setShowAddModal}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Add New Record</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="vertical" className="text-xs mb-1.5 block">Vertical *</Label>
                <Input
                  id="vertical"
                  value={newRecord.vertical}
                  onChange={e => setNewRecord({...newRecord, vertical: e.target.value})}
                  className="h-8 text-xs"
                  placeholder="e.g. CCR, FSP"
                />
              </div>
              <div>
                <Label htmlFor="account" className="text-xs mb-1.5 block">Account *</Label>
                <Input
                  id="account"
                  value={newRecord.account}
                  onChange={e => setNewRecord({...newRecord, account: e.target.value})}
                  className="h-8 text-xs"
                  placeholder="e.g. Deluxe"
                />
              </div>
            </div>
            <div>
              <Label htmlFor="project" className="text-xs mb-1.5 block">Project *</Label>
              <Input
                id="project"
                value={newRecord.project}
                onChange={e => setNewRecord({...newRecord, project: e.target.value})}
                className="h-8 text-xs"
                placeholder="Project name"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label htmlFor="customer" className="text-xs mb-1.5 block">Client Name *</Label>
                <Input
                  id="customer"
                  value={newRecord.customer}
                  onChange={e => setNewRecord({...newRecord, customer: e.target.value})}
                  className="h-8 text-xs"
                  placeholder="Full name"
                />
              </div>
              <div>
                <Label htmlFor="designation" className="text-xs mb-1.5 block">Designation</Label>
                <Input
                  id="designation"
                  value={newRecord.designation}
                  onChange={e => setNewRecord({...newRecord, designation: e.target.value})}
                  className="h-8 text-xs"
                  placeholder="e.g. VP"
                />
              </div>
              <div>
                <Label htmlFor="email" className="text-xs mb-1.5 block">Email *</Label>
                <Input
                  id="email"
                  value={newRecord.email}
                  onChange={e => setNewRecord({...newRecord, email: e.target.value})}
                  className="h-8 text-xs"
                  placeholder="email@co.com"
                  type="email"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="quarter" className="text-xs mb-1.5 block">Quarter</Label>
                <Input
                  id="quarter"
                  value={newRecord.quarter}
                  onChange={e => setNewRecord({...newRecord, quarter: e.target.value})}
                  className="h-8 text-xs"
                  placeholder="Q1-2026"
                />
              </div>
              <div>
                <Label htmlFor="engagement_type" className="text-xs mb-1.5 block">Engagement Type</Label>
                <Select value={newRecord.engagement_type} onValueChange={val => setNewRecord({...newRecord, engagement_type: val})}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Select...</SelectItem>
                    <SelectItem value="Staff Augmentation">Staff Augmentation</SelectItem>
                    <SelectItem value="Managed Services">Managed Services</SelectItem>
                    <SelectItem value="Implementation">Implementation</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowAddModal(false)}>Cancel</Button>
            <Button
              onClick={handleAdd}
              disabled={!newRecord.vertical || newRecord.vertical === 'none' || !newRecord.account || !newRecord.project || !newRecord.customer || !newRecord.email}
            >
              Add Record
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
