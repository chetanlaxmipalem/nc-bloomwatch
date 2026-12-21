import sys, unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from validate_lab import labels,build,metrics,fit_candidate,candidate_probability,summarize,DATA

class LabStudyTests(unittest.TestCase):
    def test_labels_and_duplicate_handling(self):
        rows,counts=labels(DATA/'mattamuskeet_wqp.zip')
        self.assertEqual(counts['raw_chlorophyll_rows'],73)
        self.assertEqual(counts['excluded_rows'],7)
        self.assertEqual(counts['station_days'],51)
        self.assertEqual(len({(r['station_id'],r['sample_date']) for r in rows}),51)
        self.assertTrue(all(r['target']==int(r['chlorophyll_median_ug_l']>40) for r in rows))
    def test_lagged_features_and_splits(self):
        rows,_=build()
        self.assertTrue(all(r['feature_date']<r['sample_date'] for r in rows))
        complete=[r for r in rows if r['complete_case']]
        self.assertEqual(len(complete),46)
        self.assertTrue(all(int(r['sample_date'][:4])<2016 for r in complete if r['split']=='development'))
        self.assertTrue(all(int(r['sample_date'][:4])>=2016 for r in complete if r['split']=='holdout'))
    def test_metrics_confusion_matrix(self):
        rows=[{'target':1,'p':1},{'target':1,'p':0},{'target':0,'p':1},{'target':0,'p':0}]
        m=metrics(rows,'p')
        self.assertEqual((m['tp'],m['tn'],m['fp'],m['fn']),(1,1,1,1))
        self.assertEqual(m['balanced_accuracy'],.5)
    def test_proxy_does_not_leak_into_score(self):
        rows,_=build()
        dev=[r for r in rows if r['complete_case'] and r['split']=='development']
        params=fit_candidate(dev)
        r=dict(dev[0]); p=candidate_probability(r,params)
        r['chlorophyll_median_ug_l']=9999; r['target']=1-r['target']
        self.assertEqual(p,candidate_probability(r,params))
        self.assertNotIn('chlorophyll_median_ug_l',params['features'])
    def test_held_out_results_regression(self):
        result=summarize(False)
        self.assertEqual((result['counts']['development_n'],result['counts']['holdout_n']),(37,9))
        m=result['holdout']['BFCI']
        self.assertEqual((m['tp'],m['tn'],m['fp'],m['fn']),(2,2,0,5))
        m=result['holdout']['Candidate-logistic']
        self.assertEqual((m['tp'],m['tn'],m['fp'],m['fn']),(1,2,0,6))

if __name__=='__main__':unittest.main()
