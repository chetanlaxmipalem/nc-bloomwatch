#!/usr/bin/env python3
"""Retrospective chlorophyll-a proxy classification, not HAB/toxicity detection."""
from pathlib import Path
from collections import defaultdict, Counter
import csv, json, math, zipfile
from datetime import date,timedelta
from statistics import median
from bfci import evaluate
from historical_inputs import rdb, rainfall, antecedent_rain

ROOT=Path(__file__).resolve().parent
DATA=ROOT/'data'
STATIONS={'21NC03WQ-0208458892':'0208458892','21NC03WQ-208458892':'0208458892',
          '21NC03WQ-0208458893':'0208458893','21NC03WQ-208458893':'0208458893'}
THRESHOLD=40
BFCI_THRESHOLD=55
TEMP_THRESHOLD=25
PH_THRESHOLD=8.5
# Freeze these before inspecting held-out predictions: early years development, later years testing.
HOLDOUT_YEAR=2016
COMMENT_FIELDS=('ResultCommentText','ResultLaboratoryCommentCode','ResultLaboratoryCommentText')

def labels(path, include_comments=False):
    with zipfile.ZipFile(path) as z, z.open('biologicalresult.csv') as f:
        from io import TextIOWrapper
        rows=list(csv.DictReader(TextIOWrapper(f,encoding='utf-8-sig')))
    selected=[r for r in rows if r['CharacteristicName']=='Chlorophyll a']
    groups=defaultdict(list); rejected=[]
    for r in selected:
        try:
            amount=float(r['ResultMeasureValue']); depth=float(r['ActivityDepthHeightMeasure/MeasureValue'])
            valid=math.isfinite(amount) and amount>=0 and math.isfinite(depth) and 0<=depth<=.5
        except (ValueError,TypeError): valid=False
        flags=';'.join(r.get(field,'').strip() for field in COMMENT_FIELDS if r.get(field,'').strip())
        if r['MonitoringLocationIdentifier'] not in STATIONS or not valid or r['ActivityDepthHeightMeasure/MeasureUnitCode']!='m' or r['ResultMeasure/MeasureUnitCode']!='ug/L' or r['ActivityTypeCode']!='Sample-Routine' or r['ResultStatusIdentifier']!='Final' or r['ResultValueTypeName']!='Actual' or r['ResultDetectionConditionText'].strip() or r['MeasureQualifierCode'].strip() or (flags and not include_comments):
            rejected.append(dict(activity=r['ActivityIdentifier'],reason='quality, depth, units, or comment exclusion',flags=flags)); continue
        station=STATIONS[r['MonitoringLocationIdentifier']]
        d=date.fromisoformat(r['ActivityStartDate'])
        groups[(station,d)].append((amount,r['ActivityIdentifier'],r['MonitoringLocationIdentifier'],flags))
    results=[]
    for (station,day),obs in sorted(groups.items(),key=lambda x:(x[0][1],x[0][0])):
        amounts=[r[0] for r in obs]
        labels={int(v>THRESHOLD) for v in amounts}
        result=dict(station_id=station,sample_date=day.isoformat(),chlorophyll_median_ug_l=median(amounts),chlorophyll_min_ug_l=min(amounts),chlorophyll_max_ug_l=max(amounts),sample_rows=len(obs),
                    sample_ids=';'.join(r[1] for r in obs),source_station_ids=';'.join(sorted({r[2] for r in obs})),source_comments=';'.join(sorted({r[3] for r in obs if r[3]})),target=(labels.pop() if len(labels)==1 else None))
        results.append(result)
    return results,dict(all_results=len(rows),raw_chlorophyll_rows=len(selected),excluded_rows=len(rejected),retained_rows=sum(r['sample_rows'] for r in results),station_days=len(results),ambiguous_label_days=sum(r['target'] is None for r in results))

def build(include_comments=False):
    observations,counts=labels(DATA/'mattamuskeet_wqp.zip',include_comments)
    temperature=rdb(DATA/'mattamuskeet_mean.rdb','_00010_00003')
    ph=rdb(DATA/'mattamuskeet_ph.rdb','_00400_00008')
    rainfall_data=rainfall(DATA/'mattamuskeet_rain.json')
    for r in observations:
        station=r['station_id'];day=date.fromisoformat(r['sample_date']);prev=day-timedelta(days=1)
        features=dict(water_temp_c=temperature.get((station,prev)),ph=ph.get((station,prev)),rain7_mm=antecedent_rain(rainfall_data,station,day))
        # Target chlorophyll measurement is deliberately never passed to evaluate().
        metric=evaluate(features)
        r.update(features,feature_date=prev.isoformat(),split='development' if day.year<HOLDOUT_YEAR else 'holdout')
        r.update(bfci_score=metric['score'] if metric else None,coverage=metric['coverage'] if metric else None,uncertain_category=metric['proxy_ambiguous'] if metric else None,
                 bfci_alert=int(metric['score']>=BFCI_THRESHOLD) if metric else None,
                 temperature_alert=int(features['water_temp_c']>=TEMP_THRESHOLD) if features['water_temp_c'] is not None else None,
                 ph_alert=int(features['ph']>=PH_THRESHOLD) if features['ph'] is not None else None,
                 complete_case=all(v is not None for v in features.values()) and r['target'] is not None)
    return observations,counts

def metrics(rows,pred,score=None):
    pairs=[(int(r['target']),int(r[pred])) for r in rows]
    tp=sum(y==1 and p==1 for y,p in pairs); tn=sum(y==0 and p==0 for y,p in pairs)
    fp=sum(y==0 and p==1 for y,p in pairs); fn=sum(y==1 and p==0 for y,p in pairs)
    sensitivity=tp/(tp+fn) if tp+fn else None; specificity=tn/(tn+fp) if tn+fp else None
    auc=None
    if score:
        positives=[r[score] for r in rows if r['target']==1];negatives=[r[score] for r in rows if r['target']==0]
        if positives and negatives: auc=sum((a>b)+.5*(a==b) for a in positives for b in negatives)/(len(positives)*len(negatives))
    return dict(n=len(pairs),tp=tp,tn=tn,fp=fp,fn=fn,sensitivity=sensitivity,specificity=specificity,
                accuracy=(tp+tn)/len(pairs) if pairs else None,balanced_accuracy=(sensitivity+specificity)/2 if sensitivity is not None and specificity is not None else None,auc=auc)

def fit_candidate(dev):
    # Explicit model: ridge-regularized logistic regression, three standardized inputs;
    # inverse-class-frequency weights; fixed regularization, no hyperparameter search.
    # Only development samples are passed here. Coefficients are not production weights.
    from sklearn.linear_model import LogisticRegression
    from sklearn.preprocessing import StandardScaler
    features=['water_temp_c','ph','rain7_mm']
    X=[[r[k] for k in features] for r in dev]; y=[r['target'] for r in dev]
    scaler=StandardScaler().fit(X)
    model=LogisticRegression(C=1,class_weight='balanced',solver='liblinear',random_state=0).fit(scaler.transform(X),y)
    params=dict(features=features,mean=scaler.mean_.tolist(),scale=scaler.scale_.tolist(),coefficients=model.coef_[0].tolist(),intercept=float(model.intercept_[0]),threshold=.5,training_n=len(dev))
    return params

def candidate_probability(row,params):
    z=params['intercept']+sum(c*(row[k]-m)/s for k,m,s,c in zip(params['features'],params['mean'],params['scale'],params['coefficients']))
    return 1/(1+math.exp(-z))

def summarize(include_comments=False):
    rows,counts=build(include_comments)
    complete=[r for r in rows if r['complete_case']]
    dev=[r for r in complete if r['split']=='development']
    hold=[r for r in complete if r['split']=='holdout']
    params=fit_candidate(dev)
    for r in rows:
        r['candidate_score']=candidate_probability(r,params) if r['complete_case'] else None
        r['candidate_alert']=int(r['candidate_score']>=.5) if r['complete_case'] else None
        r['majority_alert']=int(sum(d['target'] for d in dev)>=len(dev)/2)
    counts.update(scored_bfci=sum(r['bfci_score'] is not None and r['target'] is not None for r in rows),
                  complete_case=len(complete),target_high=sum(r['target']==1 for r in rows),target_lower=sum(r['target']==0 for r in rows),
                  development_n=len(dev),holdout_n=len(hold),development_high=sum(r['target']==1 for r in dev),holdout_high=sum(r['target']==1 for r in hold))
    result=dict(counts=counts,candidate_parameters=params)
    for name,part in [('development',dev),('holdout',hold),('all_complete',complete)]:
        result[name]={m:metrics(part,p,s) for m,p,s in [('BFCI','bfci_alert','bfci_score'),('Temperature','temperature_alert','water_temp_c'),('pH','ph_alert','ph'),('Always-development-majority','majority_alert','majority_alert'),('Candidate-logistic','candidate_alert','candidate_score')]}
    suffix='comments_included' if include_comments else 'strict'
    with (DATA/f'proxy_station_days_{suffix}.csv').open('w',newline='') as f:
        w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows(rows)
    (DATA/f'proxy_results_{suffix}.json').write_text(json.dumps(result,indent=2)+'\n')
    print(json.dumps(result,indent=2))
    return result

if __name__=='__main__':
    summarize(False)
    summarize(True)
