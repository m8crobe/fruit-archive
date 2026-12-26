"""실제 수집 보고서를 사용해 외부 요청과 저장 없이 변환 경계를 확인한다."""
import contextlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from scripts.ingest.submit_output import submit_to_ingest_api
from scripts.public_api import collect_at_kamis_prices as kamis
from scripts.public_api.collect_naver_searchad_all import parse_qc
from scripts.public_api.fetch_search_trends import _parse_naver_qc


class PipelineTests(unittest.TestCase):
    def test_search_counts(self):
        for parse in (parse_qc, _parse_naver_qc):
            self.assertEqual(parse("< 10"), (None, True))
            self.assertEqual(parse("48,440"), (48440, False))
            for invalid in (False, "< 100", None, "1.2", "-1", "집계 오류 403"):
                self.assertEqual(parse(invalid), (None, False))

    def test_public_response(self):
        self.assertEqual(kamis.price_items({"response": {"body": {"totalCount": 0, "items": None}}}), ([], 0))
        with self.assertRaises(RuntimeError):
            kamis.price_items({"response": {"body": {"totalCount": 1, "items": None}}})
        self.assertEqual(kamis.parse_unit("10", "개"), ("10개", "개", None, 10))
        self.assertEqual(kamis.parse_unit("2", "kg"), ("2kg", None, 2000, None))
        self.assertNotIn(("바나나", "수입"), kamis.STRICT_CULTIVAR_MAP)
        self.assertNotIn(("키위", "골드"), kamis.STRICT_CULTIVAR_MAP)

    def test_kamis_to_submission(self):
        report = json.loads((kamis.DEFAULT_OUT_PATH.parent / "at_kamis_collection_report.json").read_text(encoding="utf-8"))
        fruit = next(f for f in report["varieties"] if f["slug"] == "hongro-apple")
        row = dict(item_nm="사과", vrty_nm="홍로", ctgry_cd="400", unit_sz="10", unit="개",
                   grd_nm="상품", exmn_ymd=fruit["latest_date"].replace("-", ""),
                   exmn_dd_prc=fruit["latest_price_krw"])
        with tempfile.TemporaryDirectory() as temp:
            output = Path(temp) / "batch.json"
            with (
                patch.object(sys, "argv", ["", "--out", str(output)]),
                patch.object(kamis, "get_api_keys", return_value=("", "")),
                patch.object(kamis, "http_get_json", return_value={"response": {"body": {"items": {"item": row}}}}),
                patch.object(kamis, "fetch_daily_history", return_value={}),
                contextlib.redirect_stdout(io.StringIO()),
            ):
                self.assertEqual(kamis.main(), 0)
            result = submit_to_ingest_api(output, "", dry_run=True)
            self.assertEqual(result["rejected"], 0)
            self.assertEqual(len(json.loads(output.read_text(encoding="utf-8"))["price_observations"]), 1)
            with self.assertRaises(ValueError):
                submit_to_ingest_api(output, "https://example.invalid/api/ingest")

    def test_retail_price_parser_rules(self):
        from scripts.ingest import collect_retail_prices as retail

        self.assertTrue(retail.is_processed_name("[제주랑] 한라봉감귤주스 320mL"))
        self.assertTrue(retail.is_processed_name("알이 크고 묵직한 대봉곶감 3입"))
        self.assertFalse(retail.is_processed_name("(농할) 국내산 제주 레드향 2kg 중과"))
        self.assertTrue(retail.has_multiple_options("[깨비농원] 제주 고당도 황금향 2.5kg / 4.5kg"))
        self.assertTrue(retail.has_multiple_options("고당도 부사사과 2kg 3kg 5kg"))
        self.assertFalse(retail.has_multiple_options("[귤로장생] 당도선별 레드향 1.2kg (4입)"))
        self.assertEqual(retail.parse_single_weight_grams("1.2kg"), 1200)
        self.assertEqual(retail.parse_single_weight_grams("500g x 2팩"), 1000)
        self.assertIsNone(retail.parse_single_weight_grams("1.5~2kg"))
        self.assertEqual(retail.parse_exact_count("레드향 1.2kg (4입)"), 4)
        self.assertIsNone(retail.parse_exact_count("윈터프린스 1kg (4~7입)"))
        self.assertEqual(
            retail.parse_kurly_shipping(
                {"isFreeDelivery": False, "deliveryTypeInfos": [{"deliveryFeeDescription": "3,000원 (4만원 이상 무료)"}]}
            ),
            (False, 3000, 40000),
        )


if __name__ == "__main__":
    unittest.main()

