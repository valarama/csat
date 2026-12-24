import React, { useState, useEffect } from 'react';
import { Sparkles } from 'lucide-react';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../ui/card';
import { Progress } from '../ui/progress';
import { Badge } from '../ui/badge';
import { cn } from '../../lib/utils';
import { toast } from 'sonner';

function authHeaders(extra = {}) {
  const token = localStorage.getItem('csat_token');
  return { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}`, ...extra };
}

export function AnalyticsTab() {
  const [analytics, setAnalytics] = useState(null);
  const [detailedAnalytics, setDetailedAnalytics] = useState(null);
  const [aiInsights, setAiInsights] = useState('');
  const [loading, setLoading] = useState(true);
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => {
    async function loadAnalytics() {
      setLoading(true);
      try {
        const [basicRes, detailedRes] = await Promise.all([
          fetch('/api/analytics', { headers: authHeaders() }),
          fetch('/api/analytics/detailed', { headers: authHeaders() })
        ]);
        const basicJson = await basicRes.json();
        const detailedJson = await detailedRes.json();
        if (basicJson.success) setAnalytics(basicJson.data);
        if (detailedJson.success) setDetailedAnalytics(detailedJson.data);
      } catch (e) {
        console.error(e);
        toast.error('Failed to load analytics');
      }
      setLoading(false);
    }
    loadAnalytics();
  }, []);

  const generateInsights = async () => {
    setAiLoading(true);
    try {
      const res = await fetch('/api/ai-insights', {
        method: 'POST',
        headers: authHeaders(),
      });

      if (res.status === 401) {
        toast.error('Session expired. Please log out and log back in.');
        setAiLoading(false);
        return;
      }

      const json = await res.json();
      if (json.success) {
        setAiInsights(json.insights);
        toast.success('Insights generated!');
      } else {
        toast.error(json.error || 'Failed to generate insights');
      }
    } catch (e) {
      console.error(e);
      toast.error('Error generating insights');
    }
    setAiLoading(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full"></div>
      </div>
    );
  }

  if (!analytics) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-muted-foreground">Failed to load analytics data</p>
      </div>
    );
  }

  const kpis = [
    { label: 'Surveys Sent', value: analytics.totalSent || 0 },
    { label: 'Responses', value: analytics.totalReceived || 0 },
    { label: 'Response Rate', value: `${analytics.responseRate || 0}%` },
    { label: 'Avg CSAT', value: (analytics.avgScore || 0).toFixed(1) },
    { label: 'NPS Score', value: analytics.npsScore || 0 },
  ];

  return (
    <div className="flex flex-col h-full overflow-auto space-y-6 pb-6">
      {/* Header */}
      <div className="flex items-center justify-between px-6 pt-4">
        <h1 className="text-lg font-bold">Analytics Dashboard</h1>
        <Button
          onClick={generateInsights}
          disabled={aiLoading}
          variant="outline"
          className="gap-2 text-purple-600 border-purple-500/30 hover:bg-purple-500/10"
        >
          {aiLoading ? (
            <>
              <div className="animate-spin h-4 w-4 border-2 border-purple-600 border-t-transparent rounded-full"></div>
              Generating...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              AI Insights
            </>
          )}
        </Button>
      </div>

      <div className="px-6 space-y-6">
        {/* KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          {kpis.map((kpi, idx) => (
            <Card key={idx} className="bg-card">
              <CardHeader className="pb-2">
                <CardDescription className="text-xs">{kpi.label}</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{kpi.value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Vertical Performance */}
        {analytics.verticalData && analytics.verticalData.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Vertical Performance</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {analytics.verticalData.map((v, idx) => (
                <div key={idx} className="flex items-center gap-3">
                  <div className="w-28 text-sm text-muted-foreground truncate">{v.name}</div>
                  <Progress value={(v.score / 5) * 100} className="flex-1 h-2" />
                  <div className="text-sm font-medium w-10 text-right">{v.score}</div>
                  <div className="text-xs text-muted-foreground w-20">({v.surveys})</div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Survey Type Distribution */}
        {analytics.surveyTypeDistribution && analytics.surveyTypeDistribution.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Survey Type Distribution</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-3">
                {analytics.surveyTypeDistribution.map((s, idx) => (
                  <div key={idx} className="flex items-center justify-between px-4 py-2.5 bg-muted/50 rounded-lg">
                    <span className="text-sm text-muted-foreground">{s.type}</span>
                    <span className="text-sm font-medium text-primary">{s.count}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* AI Insights */}
        {aiInsights && (
          <Card className="border-purple-500/20">
            <CardHeader>
              <CardTitle className="text-sm flex items-center gap-2 text-purple-600">
                <Sparkles className="h-4 w-4" />
                AI-Generated Insights
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed">
                {aiInsights}
              </p>
            </CardContent>
          </Card>
        )}

        {/* Detailed Analytics Sections */}
        {detailedAnalytics && (
          <>
            {/* General Survey Analytics */}
            {(detailedAnalytics.general?.top5?.length > 0 || detailedAnalytics.general?.positiveComments?.length > 0) && (
              <div className="space-y-4">
                <h2 className="text-base font-semibold px-6">General Survey Analytics</h2>

                {/* Top 5 Projects */}
                {detailedAnalytics.general.top5.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm flex items-center gap-2 text-green-600 dark:text-green-400">
                        Top 5 Projects by Score
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {detailedAnalytics.general.top5.map((proj, idx) => (
                        <div key={idx} className="flex items-center justify-between p-4 bg-green-50 dark:bg-green-950 rounded-lg border border-green-500/30 dark:border-green-500/50">
                          <div className="flex-1">
                            <p className="text-sm font-bold text-foreground">#{idx + 1} {proj.projectName}</p>
                            <p className="text-xs text-muted-foreground">{proj.responseCount} response{proj.responseCount !== 1 ? 's' : ''}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-2xl font-bold text-green-600 dark:text-green-300">{proj.avgOverall.toFixed(2)}</p>
                            <p className="text-xs font-semibold text-green-600 dark:text-green-400 mt-1">NPS: {proj.avgNps.toFixed(1)}</p>
                          </div>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                )}

                {/* Bottom 5 Projects */}
                {detailedAnalytics.general.bottom5.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm flex items-center gap-2 text-red-600 dark:text-red-400">
                        Bottom 5 Projects by Score
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {detailedAnalytics.general.bottom5.map((proj, idx) => (
                        <div key={idx} className="flex items-center justify-between p-4 bg-red-50 dark:bg-red-950 rounded-lg border border-red-500/30 dark:border-red-500/50">
                          <div className="flex-1">
                            <p className="text-sm font-bold text-foreground">#{idx + 1} {proj.projectName}</p>
                            <p className="text-xs text-muted-foreground">{proj.responseCount} response{proj.responseCount !== 1 ? 's' : ''}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-2xl font-bold text-red-600 dark:text-red-300">{proj.avgOverall.toFixed(2)}</p>
                            <p className="text-xs font-semibold text-red-600 dark:text-red-400 mt-1">NPS: {proj.avgNps.toFixed(1)}</p>
                          </div>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                )}

                {/* Positive Comments */}
                {detailedAnalytics.general.positiveComments.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm flex items-center gap-2 text-green-600 dark:text-green-400">
                        Top 5 Positive Comments
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {detailedAnalytics.general.positiveComments.map((comment, idx) => (
                        <div key={idx} className="p-4 bg-green-50 dark:bg-green-950 rounded-lg border border-green-500/30 dark:border-green-500/50">
                          <div className="flex items-start gap-3 mb-2">
                            <p className="text-sm italic text-green-900 dark:text-green-100 flex-1">"{comment.text}"</p>
                            <span className="text-lg font-bold text-white dark:text-white bg-green-600 dark:bg-green-500 px-3 py-1 rounded-md shrink-0">
                              {comment.score.toFixed(2)}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">— {comment.respondent} • {comment.projectName}</p>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                )}

                {/* Negative Comments */}
                {detailedAnalytics.general.negativeComments.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm flex items-center gap-2 text-red-600 dark:text-red-400">
                        Top 5 Negative Comments
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {detailedAnalytics.general.negativeComments.map((comment, idx) => (
                        <div key={idx} className="p-4 bg-red-50 dark:bg-red-950 rounded-lg border border-red-500/30 dark:border-red-500/50">
                          <div className="flex items-start gap-3 mb-2">
                            <p className="text-sm italic text-red-900 dark:text-red-100 flex-1">"{comment.text}"</p>
                            <span className="text-lg font-bold text-white dark:text-white bg-red-600 dark:bg-red-500 px-3 py-1 rounded-md shrink-0">
                              {comment.score.toFixed(2)}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">— {comment.respondent} • {comment.projectName}</p>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                )}
              </div>
            )}

            {/* CXO Survey Analytics */}
            {(detailedAnalytics.cxo?.top5?.length > 0 || detailedAnalytics.cxo?.positiveComments?.length > 0) && (
              <div className="space-y-4">
                <h2 className="text-base font-semibold px-6">CXO/CTO Survey Analytics</h2>

                {/* Top 5 Projects */}
                {detailedAnalytics.cxo.top5.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm flex items-center gap-2 text-green-600 dark:text-green-400">
                        Top 5 Projects by Score
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {detailedAnalytics.cxo.top5.map((proj, idx) => (
                        <div key={idx} className="flex items-center justify-between p-4 bg-green-50 dark:bg-green-950 rounded-lg border border-green-500/30 dark:border-green-500/50">
                          <div className="flex-1">
                            <p className="text-sm font-bold text-foreground">#{idx + 1} {proj.projectName}</p>
                            <p className="text-xs text-muted-foreground">{proj.responseCount} response{proj.responseCount !== 1 ? 's' : ''}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-2xl font-bold text-green-600 dark:text-green-300">{proj.avgOverall.toFixed(2)}</p>
                            <p className="text-xs font-semibold text-green-600 dark:text-green-400 mt-1">NPS: {proj.avgNps.toFixed(1)}</p>
                          </div>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                )}

                {/* Bottom 5 Projects */}
                {detailedAnalytics.cxo.bottom5.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm flex items-center gap-2 text-red-600 dark:text-red-400">
                        Bottom 5 Projects by Score
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {detailedAnalytics.cxo.bottom5.map((proj, idx) => (
                        <div key={idx} className="flex items-center justify-between p-4 bg-red-50 dark:bg-red-950 rounded-lg border border-red-500/30 dark:border-red-500/50">
                          <div className="flex-1">
                            <p className="text-sm font-bold text-foreground">#{idx + 1} {proj.projectName}</p>
                            <p className="text-xs text-muted-foreground">{proj.responseCount} response{proj.responseCount !== 1 ? 's' : ''}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-2xl font-bold text-red-600 dark:text-red-300">{proj.avgOverall.toFixed(2)}</p>
                            <p className="text-xs font-semibold text-red-600 dark:text-red-400 mt-1">NPS: {proj.avgNps.toFixed(1)}</p>
                          </div>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                )}

                {/* Positive Comments */}
                {detailedAnalytics.cxo.positiveComments.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm flex items-center gap-2 text-green-600 dark:text-green-400">
                        Top 5 Positive Comments
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {detailedAnalytics.cxo.positiveComments.map((comment, idx) => (
                        <div key={idx} className="p-4 bg-green-50 dark:bg-green-950 rounded-lg border border-green-500/30 dark:border-green-500/50">
                          <div className="flex items-start gap-3 mb-2">
                            <p className="text-sm italic text-green-900 dark:text-green-100 flex-1">"{comment.text}"</p>
                            <span className="text-lg font-bold text-white dark:text-white bg-green-600 dark:bg-green-500 px-3 py-1 rounded-md shrink-0">
                              {comment.score.toFixed(2)}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">— {comment.respondent} • {comment.projectName}</p>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                )}

                {/* Negative Comments */}
                {detailedAnalytics.cxo.negativeComments.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm flex items-center gap-2 text-red-600 dark:text-red-400">
                        Top 5 Negative Comments
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {detailedAnalytics.cxo.negativeComments.map((comment, idx) => (
                        <div key={idx} className="p-4 bg-red-50 dark:bg-red-950 rounded-lg border border-red-500/30 dark:border-red-500/50">
                          <div className="flex items-start gap-3 mb-2">
                            <p className="text-sm italic text-red-900 dark:text-red-100 flex-1">"{comment.text}"</p>
                            <span className="text-lg font-bold text-white dark:text-white bg-red-600 dark:bg-red-500 px-3 py-1 rounded-md shrink-0">
                              {comment.score.toFixed(2)}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">— {comment.respondent} • {comment.projectName}</p>
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
