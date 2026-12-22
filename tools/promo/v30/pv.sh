#!/bin/bash
# 미리보기: pv.sh 맵 장면들 [몇 장에 한 장] [q] → /tmp/promo_v/p_<첫 장면>.jpg
D=$(cd "$(dirname "$0")"; pwd); O=/tmp/promo_v; M=$1; L=$2; E=${3:-10}; Q=${4:-low}; mkdir -p $O/pv; for s in ${L//,/ }; do rm -f $O/pv/${s}_*.jpg; done
python3 $D/film.py $M $L --w 270 --h 480 --every $E --out pv --q $Q && python3 $D/sheet.py $O/p_${L%%,*}.jpg 8 240 $(for s in ${L//,/ }; do ls $O/pv/${s}_*.jpg; done)
