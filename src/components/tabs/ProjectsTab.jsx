import React, { useState, useEffect, useCallback } from 'react';
import { Search, RefreshCw, ChevronRight, Plus, X, Users } from 'lucide-react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Badge } from '../ui/badge';
import { Card } from '../ui/card';
import { Label } from '../ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/table';
import { cn } from '../../lib/utils';
import { toast } from 'sonner';

function authHeaders(extra = {}) {
  const token = localStorage.getItem('csat_token');
  return { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}`, ...extra };
}

export function ProjectsTab() {
  const [allRows, setAllRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [verticalFilter, setVerticalFilter] = useState('');
  const [accountFilter, setAccountFilter] = useState('');
  const [expandedProject, setExpandedProject] = useState(null);
  const [filterOptions, setFilterOptions] = useState({ verticals: [], accounts: [] });
  const [showAddCustomer, setShowAddCustomer] = useState(null);
  const [newCustomer, setNewCustomer] = useState({ name: '', designation: '', email: '' });
  const [addLoading, setAddLoading] = useState(false);
  const [page, setPage] = useState(1);
  const perPage = 10;

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/projects', { headers: authHeaders() });
      const data = await res.json();
      if (data.success) {
        setAllRows(data.data);
        const verticals = [...new Set(data.data.map(r => r.vertical).filter(Boolean))].sort();
        const accounts = [...new Set(data.data.map(r => r.account).filter(Boolean))].sort();
        setFilterOptions({ verticals, accounts });
      }
    } catch (e) {
      console.error(e);
      toast.error('Failed to load projects');
    }
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  // Cascade accounts when vertical changes
  useEffect(() => {
    if (verticalFilter && verticalFilter !== 'all') {
      const filtered = allRows.filter(r => r.vertical === verticalFilter);
      const accts = [...new Set(filtered.map(r => r.account).filter(Boolean))].sort();
      setFilterOptions(prev => ({ ...prev, accounts: accts }));
      if (accountFilter && accountFilter !== 'all' && !accts.includes(accountFilter)) setAccountFilter('all');
    } else {
      const accts = [...new Set(allRows.map(r => r.account).filter(Boolean))].sort();
      setFilterOptions(prev => ({ ...prev, accounts: accts }));
    }
  }, [verticalFilter, allRows, accountFilter]);

  // Filter rows
  const filteredRows = allRows.filter(r => {
    if (verticalFilter && verticalFilter !== 'all' && r.vertical !== verticalFilter) return false;
    if (accountFilter && accountFilter !== 'all' && r.account !== accountFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      return (r.project || '').toLowerCase().includes(q) ||
             (r.customer || '').toLowerCase().includes(q) ||
             (r.email || '').toLowerCase().includes(q) ||
             (r.account || '').toLowerCase().includes(q) ||
             (r.vertical || '').toLowerCase().includes(q);
    }
    return true;
  });

  // Group by project
  const projectGroups = {};
  filteredRows.forEach(r => {
    const key = r.project || 'Unnamed Project';
    if (!projectGroups[key]) {
      projectGroups[key] = {
        projectName: key,
        vertical: r.vertical,
        account: r.account,
        customers: [],
      };
    }

    // Extract all customers from arrays (handle both array and single value)
    const customerNames = Array.isArray(r.customer_names) ? r.customer_names : (r.customer ? [r.customer] : []);
    const emails = Array.isArray(r.emails) ? r.emails : (r.email ? [r.email] : []);
    const roles = Array.isArray(r.customer_roles) ? r.customer_roles : (r.customer_role ? [r.customer_role] : []);

    // Add each customer from the arrays
    const maxLength = Math.max(customerNames.length, emails.length, roles.length);
    for (let i = 0; i < maxLength; i++) {
      const name = customerNames[i] || '';
      const email = emails[i] || '';
      const designation = roles[i] || '';

      // Only add if name or email exists
      if (name.trim() || email.trim()) {
        projectGroups[key].customers.push({
          name: name,
          designation: designation,
          email: email,
          record_id: r.record_id,
        });
      }
    }
  });
  const projects = Object.values(projectGroups).sort((a, b) => a.projectName.localeCompare(b.projectName));
  const totalPages = Math.ceil(projects.length / perPage);
  const paginatedProjects = projects.slice((page - 1) * perPage, page * perPage);

  const handleAddCustomer = async (projectName) => {
    if (!newCustomer.name || !newCustomer.email) {
      toast.error('Name and email are required');
      return;
    }
    setAddLoading(true);
    const project = projects.find(p => p.projectName === projectName);
    const payload = {
      customerName: newCustomer.name,
      customerEmail: newCustomer.email,
      customerRole: newCustomer.designation,
      projectName: projectName,
      vertical: project?.vertical || '',
      account: project?.account || '',
    };
    console.log('[FRONTEND] Adding customer:', payload);
    try {
      const res = await fetch('/api/admin/customer', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        toast.success('Customer added successfully');
        setNewCustomer({ name: '', designation: '', email: '' });
        setShowAddCustomer(null);
        // Refresh data immediately (UPDATE is immediately consistent)
        await loadData();
      } else {
        toast.error(data.error || 'Failed to add customer');
      }
    } catch (e) {
      console.error(e);
      toast.error('Error adding customer');
    }
    setAddLoading(false);
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-border">
        <div>
          <h1 className="text-xl font-bold lg:text-2xl">Active Projects</h1>
          <p className="text-xs text-muted-foreground mt-1">
            {projects.length} projects · {filteredRows.length} total records
          </p>
        </div>
        <div className="flex items-center gap-3">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="Search projects, customers..."
              className="w-64 pl-9 h-9 text-sm"
            />
          </div>

          {/* Vertical filter */}
          <Select value={verticalFilter} onValueChange={(v) => { setVerticalFilter(v); setPage(1); }}>
            <SelectTrigger className="w-[180px] h-9 text-sm">
              <SelectValue placeholder="All Verticals" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Verticals</SelectItem>
              {filterOptions.verticals.map(v => (
                <SelectItem key={v} value={v}>{v}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Account filter */}
          <Select value={accountFilter} onValueChange={(v) => { setAccountFilter(v); setPage(1); }}>
            <SelectTrigger className="w-[180px] h-9 text-sm">
              <SelectValue placeholder="All Accounts" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Accounts</SelectItem>
              {filterOptions.accounts.map(a => (
                <SelectItem key={a} value={a}>{a}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Refresh */}
          <Button onClick={loadData} variant="outline" size="icon" className="h-9 w-9">
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Active filter chips */}
      {(verticalFilter !== 'all') || (accountFilter !== 'all') ? (
        <div className="px-6 py-2 border-b border-border flex items-center gap-2 flex-wrap">
          <span className="text-[10px] text-muted-foreground uppercase tracking-wider">Filters:</span>
          {verticalFilter && verticalFilter !== 'all' && (
            <Badge variant="secondary" className="gap-1">
              Vertical: {verticalFilter}
              <X className="h-3 w-3 cursor-pointer" onClick={() => setVerticalFilter('all')} />
            </Badge>
          )}
          {accountFilter && accountFilter !== 'all' && (
            <Badge variant="secondary" className="gap-1">
              Account: {accountFilter}
              <X className="h-3 w-3 cursor-pointer" onClick={() => setAccountFilter('all')} />
            </Badge>
          )}
          <Button
            variant="link"
            size="sm"
            className="text-xs text-destructive p-0 h-auto ml-2"
            onClick={() => { setVerticalFilter('all'); setAccountFilter('all'); }}
          >
            Clear All
          </Button>
        </div>
      ) : null}

      {/* Table */}
      <div className="flex-1 overflow-auto">
        {loading ? (
          <div className="flex items-center justify-center h-40">
            <div className="animate-spin h-6 w-6 border-2 border-primary border-t-transparent rounded-full"></div>
          </div>
        ) : projects.length === 0 ? (
          <div className="flex items-center justify-center h-40 text-muted-foreground text-sm">No projects found</div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8"></TableHead>
                <TableHead className="text-xs text-center w-16">#</TableHead>
                <TableHead className="text-xs text-center w-32">Vertical</TableHead>
                <TableHead className="text-xs w-44">Account</TableHead>
                <TableHead className="text-xs">Project Name</TableHead>
                <TableHead className="text-xs text-center w-20">Clients</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedProjects.map((proj, idx) => {
                const globalIdx = (page - 1) * perPage + idx;
                const isExpanded = expandedProject === proj.projectName;
                return (
                  <React.Fragment key={proj.projectName + globalIdx}>
                    {/* Project row */}
                    <TableRow
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => setExpandedProject(isExpanded ? null : proj.projectName)}
                    >
                      <TableCell className="p-2">
                        <ChevronRight
                          className={cn(
                            "h-4 w-4 transition-transform",
                            isExpanded && "rotate-90"
                          )}
                        />
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{globalIdx + 1}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant="outline" className="text-xs">{proj.vertical}</Badge>
                      </TableCell>
                      <TableCell className="text-sm font-medium truncate" title={proj.account}>{proj.account}</TableCell>
                      <TableCell className="text-sm text-muted-foreground truncate" title={proj.projectName}>{proj.projectName}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant="secondary" className="gap-1 text-xs">
                          <Users className="h-3 w-3" />
                          {proj.customers.length}
                        </Badge>
                      </TableCell>
                    </TableRow>

                    {/* Expanded customer table */}
                    {isExpanded && (
                      <TableRow className="bg-muted/30">
                        <TableCell colSpan={6} className="p-4">
                          <div className="space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs text-muted-foreground uppercase tracking-wider font-medium">
                                Stakeholders — {proj.projectName}
                              </span>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs gap-1"
                                onClick={() => setShowAddCustomer(proj.projectName)}
                              >
                                <Plus className="h-3 w-3" />
                                Add Customer
                              </Button>
                            </div>

                            {proj.customers.length > 0 ? (
                              <div className="border border-border rounded-lg overflow-hidden">
                                <Table className="text-xs">
                                  <TableHeader className="bg-muted/50">
                                    <TableRow>
                                      <TableHead className="px-4 py-2 text-[10px]">#</TableHead>
                                      <TableHead className="px-4 py-2 text-[10px]">Client Name</TableHead>
                                      <TableHead className="px-4 py-2 text-[10px]">Designation</TableHead>
                                      <TableHead className="px-4 py-2 text-[10px]">Email ID</TableHead>
                                    </TableRow>
                                  </TableHeader>
                                  <TableBody>
                                    {proj.customers.map((c, cIdx) => (
                                      <TableRow key={cIdx} className="hover:bg-muted/50">
                                        <TableCell className="px-4 py-2 text-xs text-muted-foreground">{cIdx + 1}</TableCell>
                                        <TableCell className="px-4 py-2 text-sm text-foreground">{c.name}</TableCell>
                                        <TableCell className="px-4 py-2 text-sm text-muted-foreground">{c.designation || '—'}</TableCell>
                                        <TableCell className="px-4 py-2 text-xs text-primary">{c.email || '—'}</TableCell>
                                      </TableRow>
                                    ))}
                                  </TableBody>
                                </Table>
                              </div>
                            ) : (
                              <div className="px-4 py-4 text-xs text-muted-foreground">No customers added yet</div>
                            )}

                            {/* Add Customer Form */}
                            {showAddCustomer === proj.projectName && (
                              <Card className="p-4 bg-muted/20 border-border">
                                <div className="flex items-end gap-3 flex-wrap">
                                  <div>
                                    <Label className="text-[10px] mb-1 block">Client Name *</Label>
                                    <Input
                                      value={newCustomer.name}
                                      onChange={e => setNewCustomer({...newCustomer, name: e.target.value})}
                                      className="w-44 h-8 text-xs"
                                      placeholder="Full name"
                                    />
                                  </div>
                                  <div>
                                    <Label className="text-[10px] mb-1 block">Designation</Label>
                                    <Input
                                      value={newCustomer.designation}
                                      onChange={e => setNewCustomer({...newCustomer, designation: e.target.value})}
                                      className="w-40 h-8 text-xs"
                                      placeholder="e.g. VP Engineering"
                                    />
                                  </div>
                                  <div>
                                    <Label className="text-[10px] mb-1 block">Email ID *</Label>
                                    <Input
                                      value={newCustomer.email}
                                      onChange={e => setNewCustomer({...newCustomer, email: e.target.value})}
                                      className="w-52 h-8 text-xs"
                                      placeholder="email@company.com"
                                      type="email"
                                    />
                                  </div>
                                  <Button
                                    onClick={() => handleAddCustomer(proj.projectName)}
                                    disabled={addLoading || !newCustomer.name || !newCustomer.email}
                                    size="sm"
                                    className="h-8 text-xs"
                                  >
                                    {addLoading ? 'Adding...' : 'Add'}
                                  </Button>
                                  <Button
                                    onClick={() => { setShowAddCustomer(null); setNewCustomer({ name: '', designation: '', email: '' }); }}
                                    variant="ghost"
                                    size="sm"
                                    className="h-8 text-xs"
                                  >
                                    Cancel
                                  </Button>
                                </div>
                              </Card>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </React.Fragment>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="px-6 py-3 border-t border-border flex items-center justify-between">
          <span className="text-xs text-muted-foreground">
            Showing {(page - 1) * perPage + 1}–{Math.min(page * perPage, projects.length)} of {projects.length} projects
          </span>
          <div className="flex items-center gap-1">
            <Button onClick={() => setPage(1)} disabled={page === 1} variant="outline" size="sm" className="h-8 text-xs">First</Button>
            <Button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} variant="outline" size="sm" className="h-8 text-xs">Prev</Button>
            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
              let p;
              if (totalPages <= 5) p = i + 1;
              else if (page <= 3) p = i + 1;
              else if (page >= totalPages - 2) p = totalPages - 4 + i;
              else p = page - 2 + i;
              return (
                <Button
                  key={p}
                  onClick={() => setPage(p)}
                  variant={p === page ? "default" : "outline"}
                  size="sm"
                  className="h-8 w-8 text-xs p-0"
                >
                  {p}
                </Button>
              );
            })}
            <Button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} variant="outline" size="sm" className="h-8 text-xs">Next</Button>
            <Button onClick={() => setPage(totalPages)} disabled={page === totalPages} variant="outline" size="sm" className="h-8 text-xs">Last</Button>
          </div>
        </div>
      )}
    </div>
  );
}
