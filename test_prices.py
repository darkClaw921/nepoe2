"""Economy cache tests without external requests."""

import json
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

import prices


class Response:
    headers = {"ETag": '"test"'}

    def __enter__(self):
        return self

    def __exit__(self, *args):
        pass

    def read(self, limit):
        return json.dumps(
            {
                "core": {"primary": "divine", "rates": {"exalted": 300}},
                "lines": [
                    {
                        "name": "Item",
                        "baseType": "Base",
                        "primaryValue": 0.5,
                        "listingCount": 9,
                        "ignored": "unused",
                    },
                    {"name": "Old", "listingCount": 0},
                ],
            }
        ).encode()


class PriceTests(unittest.TestCase):
    def test_cache(self):
        path = "/prices/Conquerors%20of%20Wraeclast/UniqueArmours"
        with (
            patch.dict(prices.cache, clear=True),
            patch.object(prices, "urlopen") as get,
            patch.object(prices.time, "time") as now,
        ):
            now.return_value = 10000
            for invalid in (
                "/prices/Standard/https://example.org",
                path + "?x",
                path + "/..",
                "/prices/bad/UniqueArmours",
            ):
                self.assertEqual(prices.get_prices(invalid)[1], 404)
            get.assert_not_called()
            get.return_value = Response()
            data, code = prices.get_prices(path)
            self.assertEqual(code, 200)
            self.assertEqual(len(data["lines"]), 1)
            self.assertNotIn("ignored", data["lines"][0])
            self.assertEqual(prices.get_prices(path)[0], data)
            get.assert_called_once()
            now.return_value += 1801
            get.side_effect = HTTPError("", 304, "", {}, None)
            updated, code = prices.get_prices(path)
            self.assertEqual(
                get.call_args.args[0].get_header("If-none-match"), '"test"'
            )
            self.assertEqual(updated["checked"], now.return_value)
            get.side_effect = TimeoutError()
            now.return_value += 1801
            self.assertEqual(prices.get_prices(path)[0], updated)
            now.return_value += 7201
            self.assertEqual(prices.get_prices(path)[1], 503)

    def test_empty_league(self):
        self.assertEqual(prices.compact({"lines": []}, "UniqueArmours")["lines"], [])

    def test_currency(self):
        data = prices.compact(
            {
                "core": {"primary": "divine"},
                "items": [{"id": "exalted", "name": "Exalted Orb"}],
                "lines": [{"id": "exalted", "primaryValue": 0.003}],
            },
            "Currency",
        )
        self.assertEqual(data["lines"], [{"name": "Exalted Orb", "value": 0.003}])


if __name__ == "__main__":
    unittest.main()
